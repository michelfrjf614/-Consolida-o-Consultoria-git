# app-html/

Coloque aqui a página HTML da aplicação com o nome `app.html`
(por exemplo, uma cópia de `Product_Setup_V6_18_1.html`).

- Na primeira vez que o servidor sobe, se o banco ainda não tiver nenhuma
  versão da página, ele importa este arquivo e o marca como ativo.
- Depois disso, novas versões são enviadas pela tela **/admin**, sem
  reiniciar o servidor e sem mexer no código.
- Arquivos `.html` desta pasta **não vão para o Git** (veja `.gitignore`),
  porque a página contém nomes de clientes e extratos.
