// Script clássico, em JavaScript antigo de propósito: se o navegador não
// conseguir rodar o jogo (src/main.ts), explica em vez de deixar o botão mudo.
window.addEventListener('load', function () {
  if (document.documentElement.getAttribute('data-booted')) return;
  document.getElementById('message-title').textContent = 'O jogo não abriu.';
  document.getElementById('message-text').textContent =
    'Atualize a página. Se continuar, use o Chrome, Edge ou Firefox atualizado, em um computador.';
  document.getElementById('message-title').hidden = false;
  document.getElementById('message').hidden = false;
});
