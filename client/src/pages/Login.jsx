import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Login() {
  const { user, login, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next')?.startsWith('/') ? params.get('next') : '/';

  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: 'user@example.com', password: 'user123' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to={next} replace />;

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const u = mode === 'login' ? await login(form.email, form.password) : await register(form.name, form.email, form.password);
      toast.show(`Welcome${mode === 'login' ? ' back' : ''}, ${u.name}.`, 'success');
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.details?.[0]?.message ? `${err.details[0].path}: ${err.details[0].message}` : err.message);
      setLoading(false);
    }
  };

  return (
    <div className="page auth-page">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>{mode === 'login' ? 'Log in to book' : 'Create your account'}</h1>
        <p className="muted">
          {mode === 'login' ? 'The demo account is filled in for you.' : 'It takes a few seconds.'}
        </p>

        {mode === 'register' && (
          <label className="field">
            <span>Name</span>
            <input name="name" autoComplete="name" value={form.name} onChange={update} required />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" value={form.email} onChange={update} required />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={form.password}
            onChange={update}
            required
            minLength={6}
          />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button className="btn btn-primary btn-wide" disabled={loading}>
          {loading ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError('');
            if (mode === 'login') setForm({ name: '', email: '', password: '' });
          }}
        >
          {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}
        </button>
      </form>
    </div>
  );
}
