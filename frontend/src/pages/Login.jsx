import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api, { API_URL, errMsg } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(new URLSearchParams(location.search).get('error') ? 'GitHub sign-in failed. Please try again.' : '');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email address');
    if (!form.password) return setError('Enter your password');
    setBusy(true);
    try {
      const { data } = await api.post('/auth/login', form);
      login(data.token, data.user);
      navigate(location.state?.from || '/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth" onSubmit={submit} noValidate>
      <h1>Log in</h1>
      {error && <p className="error">{error}</p>}
      <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></label>
      <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" /></label>
      <button className="btn full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      <a className="btn ghost full" href={`${API_URL}/api/auth/github`}>Continue with GitHub</a>
      <p className="muted">New here? <Link to="/register">Create an account</Link></p>
    </form>
  );
}
