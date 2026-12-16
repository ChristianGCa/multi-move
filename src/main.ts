import './style.css';
import { CameraError, openCamera } from './core/camera';
import { Viewport } from './core/viewport';
import { PoseDetector, type Pose } from './pose/PoseDetector';
import { drawSkeleton } from './pose/skeleton';
import { PoseSmoother } from './pose/smoothing';
import { loadSettings, saveSettings } from './settings';
import { palette, playerColors } from './theme/palette';

// F0: câmera espelhada + detecção de até 2 corpos + esqueleto de depuração.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('stage');
const ctx = canvas.getContext('2d')!;
const startScreen = $('start');
const messageScreen = $('message');
const messageText = $('message-text');
const retryBtn = $<HTMLButtonElement>('retry-btn');
const hud = $('hud');

const video = document.createElement('video');
video.className = 'source-video';
document.body.append(video);

const settings = loadSettings();
const view = new Viewport();
view.mirror = settings.mirror;

let detector: PoseDetector | null = null;
let poses: Pose[] = [];
const smoother = new PoseSmoother();
let showVideo = true;
let lastVideoTime = -1;
let loadingModel = false;

// Contadores de fps em janela de 1 s.
const counter = { frames: 0, detections: 0, cameraFrames: 0, detectMs: 0, since: performance.now() };

// Conta os frames que a câmera realmente entrega (muitas webcams caem para 15 fps com pouca luz).
function countCameraFrames(): void {
  if (!('requestVideoFrameCallback' in video)) return;
  const tick = () => {
    counter.cameraFrames++;
    video.requestVideoFrameCallback(tick);
  };
  video.requestVideoFrameCallback(tick);
}

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  if (video.videoWidth) view.fit(canvas.width, canvas.height, video.videoWidth, video.videoHeight);
}

function showMessage(text: string, canRetry: boolean): void {
  messageText.textContent = text;
  retryBtn.hidden = !canRetry;
  messageScreen.hidden = false;
}

async function loadDetector(): Promise<void> {
  loadingModel = true;
  $('hud-model').textContent = 'carregando…';
  detector?.close();
  detector = null;
  poses = [];
  smoother.reset();
  try {
    detector = await PoseDetector.create(settings.modelQuality, settings.maxPeople);
  } finally {
    loadingModel = false;
  }
  $('hud-model').textContent = detector.quality === 'lite' ? 'leve' : 'completo';
  $('hud-delegate').textContent = detector.delegate;
  $('hud-max').textContent = String(settings.maxPeople);
}

async function start(): Promise<void> {
  startScreen.hidden = true;
  messageScreen.hidden = true;
  try {
    showMessage('Abrindo a câmera…', false);
    await openCamera(video);
    showMessage('Preparando o detector de movimentos…', false);
    await loadDetector();
  } catch (err) {
    console.error(err);
    const text =
      err instanceof CameraError
        ? err.message
        : 'Não foi possível iniciar o detector de movimentos. Atualize o navegador e tente de novo.';
    showMessage(text, true);
    return;
  }
  messageScreen.hidden = true;
  hud.hidden = false;
  $('hud-res').textContent = `${video.videoWidth}×${video.videoHeight}`;
  $('hud-smooth').textContent = settings.smoothing ? 'ligada' : 'desligada';
  resize();
  countCameraFrames();
  requestAnimationFrame(frame);
}

function frame(now: number): void {
  // Só detecta quando a câmera entregou um frame novo.
  if (detector && !loadingModel && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const t0 = performance.now();
    const raw = detector.detect(video, now);
    counter.detectMs += performance.now() - t0;
    poses = settings.smoothing ? smoother.apply(raw, now) : raw;
    counter.detections++;
  }

  ctx.fillStyle = palette.ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (showVideo) view.drawVideo(ctx, video);
  if (settings.debugSkeleton) {
    poses.forEach((pose, i) => drawSkeleton(ctx, view, pose, playerColors[i % playerColors.length]));
  }

  counter.frames++;
  if (now - counter.since >= 1000) {
    const secs = (now - counter.since) / 1000;
    $('hud-fps').textContent = String(Math.round(counter.frames / secs));
    $('hud-det').textContent = String(Math.round(counter.detections / secs));
    $('hud-people').textContent = String(poses.length);
    $('hud-cam').textContent = 'requestVideoFrameCallback' in video ? String(Math.round(counter.cameraFrames / secs)) : '?';
    $('hud-ms').textContent = counter.detections ? (counter.detectMs / counter.detections).toFixed(0) : '–';
    counter.frames = 0;
    counter.detections = 0;
    counter.cameraFrames = 0;
    counter.detectMs = 0;
    counter.since = now;
  }

  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
$('start-btn').addEventListener('click', start);
retryBtn.addEventListener('click', start);

window.addEventListener('keydown', async (e) => {
  if (hud.hidden || e.repeat) return;
  const key = e.key.toLowerCase();
  if (key === 'm' && !loadingModel) {
    settings.modelQuality = settings.modelQuality === 'lite' ? 'full' : 'lite';
    saveSettings(settings);
    try {
      await loadDetector();
    } catch (err) {
      console.error(err);
      showMessage('Não foi possível carregar esse modelo.', true);
    }
  } else if (key === '1' || key === '2') {
    const n = key === '1' ? 1 : 2;
    if (n === settings.maxPeople || loadingModel) return;
    settings.maxPeople = n;
    saveSettings(settings);
    try {
      await loadDetector();
    } catch (err) {
      console.error(err);
      showMessage('Não foi possível recarregar o detector.', true);
    }
  } else if (key === 's') {
    settings.smoothing = !settings.smoothing;
    smoother.reset();
    saveSettings(settings);
    $('hud-smooth').textContent = settings.smoothing ? 'ligada' : 'desligada';
  } else if (key === 'e') {
    settings.debugSkeleton = !settings.debugSkeleton;
    saveSettings(settings);
  } else if (key === 'v') {
    showVideo = !showVideo;
  }
});
