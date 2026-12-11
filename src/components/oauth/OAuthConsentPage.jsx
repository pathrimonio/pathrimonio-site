import React, { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { describeOAuthRequest } from '../../lib/oauth/consentRequest';

// Supabase Auth (servidor OAuth 2.1) redirige aquí con ?authorization_id= cuando una app,
// como el conector de Claude, pide acceso a la cuenta. Ver docs/MCP_Remoto_Conector_Claude.md.
export default function OAuthConsentPage() {
  const authorizationId = new URLSearchParams(window.location.search).get('authorization_id') || '';
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [user, setUser] = useState(null);
  const [details, setDetails] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDetails = useCallback(async () => {
    setError('');
    if (!isSupabaseConfigured) {
      setStatus('error');
      setError('El sitio no tiene Supabase configurado.');
      return;
    }
    if (!authorizationId) {
      setStatus('error');
      setError('Falta el identificador de la solicitud de acceso. Vuelve a conectar desde la aplicación.');
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
      setStatus('signin');
      return;
    }
    setUser(userData.user);
    const { data, error: detailsError } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (detailsError) {
      setStatus('error');
      setError(detailsError.message || 'La solicitud de acceso venció. Vuelve a conectar desde la aplicación.');
      return;
    }
    // Si ya autorizó antes, Supabase devuelve directamente a dónde volver.
    if (!data?.authorization_id && data?.redirect_url) {
      window.location.assign(data.redirect_url);
      return;
    }
    setDetails(data);
    setStatus('consent');
  }, [authorizationId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const signIn = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signInError) {
      setError('Credenciales incorrectas. Verifica tu correo y contraseña.');
      return;
    }
    setPassword('');
    loadDetails();
  };

  const decide = async (approve) => {
    setBusy(true);
    setError('');
    const options = { skipBrowserRedirect: true };
    const { data, error: decisionError } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
      : await supabase.auth.oauth.denyAuthorization(authorizationId, options);
    if (decisionError || !data?.redirect_url) {
      setBusy(false);
      setError(decisionError?.message || 'No se pudo completar la autorización.');
      return;
    }
    window.location.assign(data.redirect_url);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setDetails(null);
    setStatus('signin');
  };

  const request = details ? describeOAuthRequest(details) : null;

  return (
    <div className="min-h-screen bg-surface-container-lowest flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-surface-container-low border border-outline-variant rounded-2xl p-6 shadow-2xl flex flex-col gap-5 text-on-surface">
        <div className="flex flex-col items-center gap-2 text-center">
          <img src="/logo_pathrimonio.png" alt="PATHrimonio" className="w-16 h-16 object-contain" />
          <h1 className="font-space text-lg font-semibold">Autorizar acceso a PATHrimonio</h1>
        </div>

        {status === 'loading' && <p className="text-sm text-on-surface-variant text-center">Cargando la solicitud…</p>}

        {status === 'signin' && (
          <form onSubmit={signIn} className="flex flex-col gap-3">
            <p className="text-sm text-on-surface-variant">Inicia sesión con tu cuenta del portal para revisar la solicitud.</p>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Correo"
              className="px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-sm"
              required
            />
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña"
              className="px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-sm"
              required
            />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-primary text-on-primary font-space text-sm disabled:opacity-60">
              {busy ? 'Ingresando…' : 'Iniciar sesión'}
            </button>
          </form>
        )}

        {status === 'consent' && request && (
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              <strong>{request.clientName}</strong> quiere usar PATHrimonio con tu cuenta <strong>{user?.email}</strong>.
            </p>
            <ul className="text-sm text-on-surface-variant list-disc pl-5 flex flex-col gap-1">
              <li>Podrá leer y modificar los proyectos que tu rol del portal te permite.</li>
              <li>Volverás a: <strong className="text-on-surface">{request.redirectHost}</strong></li>
              {request.scopes.length > 0 && <li>Permisos pedidos: {request.scopes.join(', ')}</li>}
            </ul>
            {request.loopbackOnly && (
              <p className="text-xs text-amber-500">
                Esta solicitud vuelve a una dirección de tu propia computadora. Autorízala solo si tú iniciaste la conexión.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button type="button" disabled={busy} onClick={() => decide(false)} className="px-4 py-2 rounded-lg border border-outline-variant font-space text-sm disabled:opacity-60">
                Rechazar
              </button>
              <button type="button" disabled={busy} onClick={() => decide(true)} className="px-4 py-2 rounded-lg bg-primary text-on-primary font-space text-sm disabled:opacity-60">
                Autorizar
              </button>
            </div>
            <button type="button" onClick={signOut} className="text-xs text-on-surface-variant underline self-center">
              No soy {user?.email}
            </button>
          </div>
        )}

        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    </div>
  );
}
