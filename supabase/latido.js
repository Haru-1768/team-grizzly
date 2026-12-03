// Tarea programada en Cloudflare Workers (cron: 0 */6 * * *). Llama a latido() de latido.sql.
export default {
  async scheduled() {
    const respuesta = await fetch('https://gbvrvmvllhetycidflpl.supabase.co/rest/v1/rpc/latido', {
      method: 'POST',
      headers: { apikey: 'sb_publishable_LKxHjZjPF2xMJsGEoWWibA_2I_TFral' },
    });
    if (!respuesta.ok) throw new Error(`Supabase respondió ${respuesta.status}`);
  },
};
