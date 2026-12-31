import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { memberApi } from './api'
import { safeNext, useMembers } from './context'
import { Card, MemberForm, PASSWORD_RULE, TextField } from './forms'

const link = 'text-brand underline'

export function SignInPage() {
  const { status, signIn } = useMembers()
  const [params] = useSearchParams()
  if (status === 'signed-in') return <Navigate to={safeNext(params.get('next'))} replace />

  return (
    <Card title="Sign in">
      <MemberForm submit="Sign in" action={(field) => signIn(field('email'), field('password'))}>
        <TextField label="Email" name="email" type="email" autoComplete="username" required />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
      </MemberForm>
      <p className="mt-6 text-sm text-muted">
        Accounts are by invitation. Were you invited? <Link to="/request-account" className={link}>Set up your account</Link>.{' '}
        Have a reset code? <Link to="/reset-password" className={link}>Set a new password</Link>.
      </p>
      <p className="mt-2 text-sm text-muted">You can browse every museum and plan trips without an account.</p>
    </Card>
  )
}

export function RequestAccountPage() {
  const [sent, setSent] = useState(false)
  if (sent) {
    return (
      <Card title="Request received">
        <p role="status" className="text-ink">
          Thank you. If you were invited, an administrator approves your account. We do not send email, so please try to{' '}
          <Link to="/sign-in" className={link}>sign in</Link> later.
        </p>
      </Card>
    )
  }

  return (
    <Card title="Set up your account">
      <p className="mb-4 text-sm text-muted">Accounts are by invitation, for a small group of people we know. If you were invited, fill this in and an administrator approves it. Everyone else can <Link to="/trips" className={link}>plan trips</Link> and keep notes without an account.</p>
      <MemberForm
        submit="Send"
        action={async (field) => {
          await memberApi.requestAccount({
            email: field('email'), password: field('password'), firstName: field('firstName'), lastName: field('lastName'),
            acceptPrivacy: field('acceptPrivacy') === 'on',
          })
          setSent(true)
        }}
      >
        <TextField label="First name" name="firstName" autoComplete="given-name" maxLength={80} required />
        <TextField label="Last name (optional)" name="lastName" autoComplete="family-name" maxLength={80} />
        <TextField label="Email" name="email" type="email" autoComplete="username" maxLength={254} required />
        <TextField label="Password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} hint={PASSWORD_RULE} required />
        <label className="mb-4 flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="acceptPrivacy" className="mt-1" required />
          <span>I have read the <Link to="/privacy" target="_blank" className={link}>privacy notice</Link> and accept it.</span>
        </label>
      </MemberForm>
    </Card>
  )
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const { forget, setNotice } = useMembers()

  return (
    <Card title="Set a new password">
      <p className="mb-4 text-sm text-muted">
        You need a reset code from an administrator. Ask for one through{' '}
        <a href="https://makeboldsolutions.com" className={link}>Make Bold Solutions</a>. A code works once, for 24 hours.
      </p>
      <MemberForm
        submit="Set new password"
        action={async (field) => {
          await memberApi.resetPassword(field('email'), field('code'), field('newPassword'))
          forget() // a reset ends every session
          setNotice('Your password was changed. Please sign in.')
          navigate('/sign-in')
        }}
      >
        <TextField label="Email" name="email" type="email" autoComplete="username" required />
        <TextField label="Reset code" name="code" autoComplete="one-time-code" required />
        <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} hint={PASSWORD_RULE} required />
      </MemberForm>
    </Card>
  )
}
