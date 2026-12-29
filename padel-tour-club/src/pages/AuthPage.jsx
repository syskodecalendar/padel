import { useState } from 'react'
import heroPadelActionImage from '../assets/hero-padel-action-DADzMDyo.jpg'
import Button from '../components/shared/Button'
import Container from '../components/shared/Container'

function AuthPage() {
  const [mode, setMode] = useState('login')

  return (
    <section className="py-10 md:py-14">
      <Container className="grid overflow-hidden rounded-2xl border border-[var(--ptc-border)] bg-white shadow-sm lg:grid-cols-[1.1fr_1fr]">
        <div className="relative hidden min-h-[620px] lg:block">
          <img
            src={heroPadelActionImage}
            alt="Padel players"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,17,27,0.5),rgba(13,17,27,0.78))]" />
          <div className="relative flex h-full flex-col justify-end p-8 text-white">
            <p className="text-[10px] uppercase tracking-[0.22em] text-orange-200">Padel Tour Club</p>
            <h2 className="font-display mt-2 text-4xl">Play Smarter. Book Faster.</h2>
            <p className="mt-3 max-w-md text-sm text-zinc-200">
              Sign in to manage your matches, bookings, and membership in one place.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 lg:p-10">
          <div className="mb-6 rounded-full bg-zinc-100 p-1">
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => setMode('login')}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'bg-[var(--ptc-accent)] text-white'
                    : 'text-[var(--ptc-muted)] hover:text-[var(--ptc-text)]'
                }`}
              >
                Login
              </button>
              <button
                onClick={() => setMode('register')}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  mode === 'register'
                    ? 'bg-[var(--ptc-accent)] text-white'
                    : 'text-[var(--ptc-muted)] hover:text-[var(--ptc-text)]'
                }`}
              >
                Register
              </button>
            </div>
          </div>

          <h1 className="font-display text-4xl">
            {mode === 'login' ? 'Welcome Back' : 'Create Account'}
          </h1>
          <p className="mt-2 text-sm text-[var(--ptc-muted)]">
            {mode === 'login'
              ? 'Log in to access your bookings and player profile.'
              : 'Register to start booking courts and join tournaments.'}
          </p>

          <form className="mt-6 space-y-4">
            {mode === 'register' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--ptc-muted)]">
                  Full Name
                </label>
                <input
                  type="text"
                  placeholder="Enter your full name"
                  className="w-full rounded-lg border border-[var(--ptc-border)] px-4 py-3 text-sm outline-none transition focus:border-[var(--ptc-accent)]"
                />
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--ptc-muted)]">
                Email
              </label>
              <input
                type="email"
                placeholder="Enter your email"
                className="w-full rounded-lg border border-[var(--ptc-border)] px-4 py-3 text-sm outline-none transition focus:border-[var(--ptc-accent)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--ptc-muted)]">
                Password
              </label>
              <input
                type="password"
                placeholder={mode === 'login' ? 'Enter your password' : 'Create a password'}
                className="w-full rounded-lg border border-[var(--ptc-border)] px-4 py-3 text-sm outline-none transition focus:border-[var(--ptc-accent)]"
              />
            </div>

            {mode === 'register' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--ptc-muted)]">
                  Confirm Password
                </label>
                <input
                  type="password"
                  placeholder="Confirm your password"
                  className="w-full rounded-lg border border-[var(--ptc-border)] px-4 py-3 text-sm outline-none transition focus:border-[var(--ptc-accent)]"
                />
              </div>
            ) : null}

            <div className="flex items-center justify-between text-xs text-[var(--ptc-muted)]">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 rounded border-[var(--ptc-border)]" />
                Remember me
              </label>
              {mode === 'login' ? <button type="button">Forgot password?</button> : null}
            </div>

            <Button className="w-full py-3 text-sm">
              {mode === 'login' ? 'Login to Account' : 'Create Account'}
            </Button>
          </form>
        </div>
      </Container>
    </section>
  )
}

export default AuthPage
