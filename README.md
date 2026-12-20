# WarFit — Domine as Praças 🏋️📍

Aplicativo (PWA instalável) de competição fitness saudável estilo War:
academias públicas e praças reais de Candeias, Jaboatão e Recife são
territórios; 4 equipes conquistam treinando neles.

- **Equipes:** Azul Atlântico · Verde Praça · Laranja Energia · Roxo Movimento
- **Territórios:** Orla de Candeias, Academia da Saúde Floriano Peixoto,
  Academia da Saúde de Massangana (Piedade), Academia da Gente do Parque da
  Cidade (Prazeres), Praça da Academia da Saúde (Barra de Jangada),
  Parque Dona Lindu, Praça do Jordão Baixo e Parque da Jaqueira
- **Pontuação:** check-in 10 pts + 10 pts a cada 10 min + missão do dia 20 pts;
  tetos de 120 pts/território/dia e 200 pts/jogador/dia; para tomar um
  território é preciso superar a equipe dona por 30 pts; check-in por GPS
  num raio de 250 m (com modo teste claramente marcado)

Este pacote é **HTML/CSS/JS puro, sem build**, pronto para hospedagem
estática gratuita, com backend gratuito no Supabase para todo mundo jogar
no mesmo mapa.

> **Modo local vs. online:** sem configurar o Supabase, o app roda em
> *modo local* (dados no `localStorage` do aparelho — ótimo para testar).
> Preenchendo `config.js`, ele passa a *online*: cadastro, treinos e
> influência são salvos no Supabase e o mapa é compartilhado entre amigos.

---

## 1) Testar no computador (sem conta nenhuma)

Na pasta `warfit-pwa`:

```bash
python3 -m http.server 8080
```

Abra <http://localhost:8080>. Cadastre apelido + equipe, toque num
território, use o **check-in de teste**, inicie o treino no modo acelerado
(1 segundo = 1 minuto) e finalize para ver pontos e conquista.

> GPS e instalação do PWA exigem **HTTPS** (ou `localhost`). Abrir o
> `index.html` direto pelo arquivo (`file://`) não ativa service worker.

## 2) Criar o backend gratuito no Supabase (~5 min)

1. Crie conta gratuita em <https://supabase.com> e um **New project**
   (plano Free; escolha uma senha de banco e guarde).
2. No projeto, abra **SQL Editor → New query**, cole todo o conteúdo de
   [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   O script é idempotente (pode rodar de novo sem zerar o placar).
3. Vá em **Project Settings → API** e copie:
   - **Project URL** (ex.: `https://abcdefgh.supabase.co`)
   - **anon public key** (a chave pública; **nunca** use a `service_role`)
4. Abra [`config.js`](config.js) e preencha:

```js
window.WARFIT_CONFIG = {
  SUPABASE_URL: "https://abcdefgh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOi..."
};
```

5. Recarregue o app: o selo no topo deve mostrar **“🟢 Online (Supabase)”**.

### ⚠️ Segurança deste MVP (importante)

Ainda **não há login/senha**. As políticas RLS do schema permitem que
qualquer pessoa com a chave pública leia e escreva jogadores, treinos e
influência — ou seja, um amigo “espertinho” consegue forjar pontos chamando
a API direto. Para testar entre amigos, tudo bem. **Antes de divulgar
publicamente:** ative Auth no Supabase, amarre cada jogador ao usuário
logado e valide a pontuação no servidor (função RPC), sem escrita direta
nas tabelas. A chave `anon` é pública por design; a `service_role` jamais
pode ir para o frontend.

## 3) Publicar grátis (escolha UM caminho)

### Opção A — GitHub Pages

1. Crie conta em <https://github.com> e um repositório público `warfit`.
2. Envie **o conteúdo desta pasta** para a raiz do repositório
   (pelo site: *Add file → Upload files*; ou via git).
3. No repositório: **Settings → Pages → Branch: `main` / (root) → Save**.
4. Em ~1 minuto o app fica em `https://SEU-USUARIO.github.io/warfit/`.

### Opção B — Netlify (arrastar e soltar)

1. Crie conta em <https://app.netlify.com>.
2. Arraste a pasta `warfit-pwa` para a área de deploy.
3. Pronto: você recebe uma URL `https://algo.netlify.app` (dá para renomear
   em *Site settings → Change site name*).

### Opção C — Vercel

1. Crie conta em <https://vercel.com> e instale a CLI (`npm i -g vercel`)
   ou conecte o repositório do GitHub.
2. Na pasta: `vercel --prod` e siga as perguntas (framework: *Other*).

Nos três casos o HTTPS já vem pronto — necessário para GPS e instalação.

## 4) Mandar para os amigos e instalar no celular

Mande o link publicado no WhatsApp. Para virar “aplicativo” com ícone:

- **Android (Chrome):** abrir o link → menu ⋮ → **Instalar aplicativo**
  (ou o botão “Instalar agora” na tela de Perfil do WarFit).
- **iPhone (Safari):** abrir o link → **Compartilhar** →
  **Adicionar à Tela de Início**.

Depois de instalado, o WarFit abre em tela cheia, com ícone próprio, e o
app shell funciona offline (o placar online precisa de internet).

## 5) Limites dos planos gratuitos (resumo)

| Serviço | Grátis inclui (aprox.) | Observação |
|---|---|---|
| Supabase Free | 500 MB de banco, 50 mil usuários ativos/mês (Auth), 2 projetos | Projeto pausa após ~1 semana sem uso; basta reativar no painel |
| GitHub Pages | Hospedagem estática com HTTPS | Repositório público no plano grátis |
| Netlify Free | 100 GB de banda/mês | Deploy por arrastar e soltar |
| Vercel Hobby | Hospedagem estática com HTTPS | Uso pessoal/não comercial |

Para um grupo de amigos disputando praças, isso sobra. Custo: **R$ 0**.

## 6) Estrutura dos arquivos

```
warfit-pwa/
├── index.html            # telas: cadastro, mapa, território, treino,
│                         # resultado, missões, ranking, perfil
├── styles.css            # visual mobile-first (tema escuro, verde-volt)
├── app.js                # regras do jogo, GPS, timer, localStorage,
│                         # integração Supabase via REST
├── config.js             # SUPABASE_URL / SUPABASE_ANON_KEY (preencher)
├── manifest.webmanifest  # PWA instalável
├── sw.js                 # service worker (offline do app shell)
├── icons/                # icon.svg + icon-192.png + icon-512.png
└── supabase/
    └── schema.sql        # tabelas, seed dos 8 territórios, RLS, views
```

## 7) Próximos passos (quando o jogo pegar)

1. **Login de verdade** (Supabase Auth: e-mail/senha ou Google) e RLS por
   usuário — acaba a forja de pontos.
2. **Anti-trapaça:** validar pontos e tetos no servidor (RPC), exigir
   permanência mínima no local, QR Code físico nas academias.
3. **Tempo real:** Supabase Realtime para o mapa mudar ao vivo e
   notificações (“sua equipe está perdendo a Orla de Candeias!”).
4. **Mais territórios** e temporadas automáticas de 28 dias com desgaste
   diário de influência (5%/dia sem defesa).
5. **Lojas (Play Store/App Store):** só depois do teste com amigos —
   as lojas cobram taxa de desenvolvedor, então essa etapa não é gratuita.
   O PWA cobre bem a fase de validação.
