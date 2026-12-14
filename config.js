/* Contrôle orienté : réglages de la base Supabase.
   Remplace les deux valeurs ci-dessous (Supabase → Project Settings → API).
   La clé « anon public » est faite pour être publique : la sécurité vient des règles écrites par supabase.sql. */
window.CO_CONFIG = {
  url: "https://lywxrxipcidgqmqosktu.supabase.co",
  anonKey: "sb_publishable_J-1rD3943DTs0m62HU7-oQ_zJ5axw5t",
  // domaine technique des identifiants (aucun e-mail n'est jamais envoyé) : ne pas changer après la mise en service
  emailDomain: "example.com"
};
