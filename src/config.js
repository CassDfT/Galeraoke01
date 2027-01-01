// Configuração do projeto Firebase (Configurações do projeto > Seus apps > Web).
// Esses valores são públicos por natureza; quem protege a sala são as regras em database.rules.json.
export const firebaseConfig = {
  apiKey: 'AIzaSyCLYjb4nPaEbcg2qexkSaMBcDfpKaGHo0k',
  authDomain: 'galeraoke01.firebaseapp.com',
  databaseURL: 'https://galeraoke01-default-rtdb.firebaseio.com',
  projectId: 'galeraoke01',
  storageBucket: 'galeraoke01.firebasestorage.app',
  messagingSenderId: '627168173658',
  appId: '1:627168173658:web:0683a7f1f84f3ce1b58263',
}

// Chave da YouTube Data API v3, para buscar músicas dentro do app. Também fica visível no site:
// restrinja a chave ao endereço do site e a essa API. Vazia, o app pede para colar o link.
export const youtubeKey = 'AIzaSyAuVPkXXZiT6X7Yfm6lhwfcc0jOxiu_ojs'
