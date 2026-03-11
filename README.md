# Trading Psychology OS — Diário Comportamental

App de psicologia comportamental para traders, com análise de IA via Claude.

## Deploy no GitHub Pages (passo a passo)

### 1. Instalar dependências
```
npm install
```

### 2. Testar localmente (opcional)
```
npm run dev
```
Acesse http://localhost:5173 para ver o app rodando.

### 3. Criar repositório no GitHub
- Acesse https://github.com/new
- Nome sugerido: `trading-diary`
- Deixe **público** (necessário para GitHub Pages gratuito)
- Clique em "Create repository"

### 4. Configurar o package.json
Abra o arquivo `package.json` e adicione o campo `homepage`:
```json
"homepage": "https://SEU_USUARIO.github.io/trading-diary"
```
Substitua `SEU_USUARIO` pelo seu usuário do GitHub.

### 5. Subir o código para o GitHub
```
git init
git add .
git commit -m "primeiro commit"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/trading-diary.git
git push -u origin main
```

### 6. Fazer o deploy
```
npm run deploy
```
Aguarde ~1 minuto. O app estará disponível em:
`https://SEU_USUARIO.github.io/trading-diary`

---

## API Key
Na primeira vez que abrir o app, ele pedirá sua chave da API da Anthropic.
- Obtenha em: https://console.anthropic.com
- A chave fica salva **apenas no seu navegador** (localStorage)
- Nunca é enviada a terceiros

## Tecnologias
- React + Vite
- Claude API (claude-sonnet-4)
- Deploy: GitHub Pages via gh-pages
