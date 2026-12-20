// Configuração do WarFit.
// Para ativar o multiplayer online (grátis), crie um projeto no Supabase,
// rode supabase/schema.sql e preencha os dois valores abaixo.
// Enquanto estiverem vazios, o app funciona em MODO LOCAL (localStorage).
window.WARFIT_CONFIG = {
  SUPABASE_URL: "",       // ex.: "https://abcdefgh.supabase.co"
  SUPABASE_ANON_KEY: ""   // chave pública "anon" do projeto (nunca use a service_role)
};
