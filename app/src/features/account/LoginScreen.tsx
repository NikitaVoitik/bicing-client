import { useRef, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import type { FieldRef } from 'app-bicingkit'
import { completeLogin, requestVerification } from '../../api/session'
import { loadAccountCache } from '../../data/account'
import { HttpError, errorLine } from '../../lib/http'
import { useNav } from '../../nav'
import { Button, Link } from '../../ui/Basics'
import { Input } from '../../ui/Input'
import { Screen } from '../../ui/Screen'
import { toast } from '../../ui/Toast'
import { Txt } from '../../ui/Txt'

type Step = 'credentials' | 'code'

/** What a failed login says. SMOU answers a wrong email or password with 404 `error_201`. */
function loginError(error: unknown): string {
  if (error instanceof HttpError) {
    const code = typeof error.body === 'object' && error.body !== null ? (error.body as Record<string, unknown>).errorCode : undefined
    if (code === 'error_201' || error.status === 404) return 'Wrong email or password.'
    if (error.status === 400 || error.status === 401) return error.message === `HTTP ${error.status}` ? 'SMOU did not accept that.' : error.message
  }
  return errorLine(error)
}

/** The SMOU login: email and password, then the verification code SMOU sends. */
export function LoginScreen() {
  const nav = useNav()
  const [step, setStep] = useState<Step>('credentials')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  // Kept in refs and in memory only: never stored, never logged.
  const email = useRef('')
  const password = useRef('')
  const code = useRef('')
  const passwordField = useRef<FieldRef>(null)
  const [filled, setFilled] = useState({ email: false, password: false, code: false })

  const finish = async (withCode: string | undefined): Promise<void> => {
    await completeLogin(email.current.trim(), password.current, withCode)
    password.current = ''
    code.current = ''
    loadAccountCache()
    toast('Logged in')
    nav.goBack()
  }

  const sendCredentials = async (): Promise<void> => {
    if (busy || email.current.trim() === '' || password.current === '') return
    setBusy(true)
    setError(undefined)
    try {
      const answer = await requestVerification(email.current.trim(), password.current)
      if (answer.needsChangePass) {
        setError('SMOU asks you to change your password. Do that in the SMOU app, then log in here.')
        return
      }
      if (answer.codeSent) setStep('code')
      else await finish(undefined)
    } catch (caught) {
      setError(loginError(caught))
    } finally {
      setBusy(false)
    }
  }

  const sendCode = async (): Promise<void> => {
    if (busy || code.current.trim() === '') return
    setBusy(true)
    setError(undefined)
    try {
      await finish(code.current.trim())
    } catch (caught) {
      setError(caught instanceof HttpError && caught.status < 500 ? 'That code was not accepted. Check it and try again.' : loginError(caught))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'code') {
    return (
      <Screen
        title="Verification code"
        back="close"
        footer={<Button label={busy ? 'Logging in' : 'Log in'} disabled={busy || filled.code === false} onPress={() => void sendCode()} />}
      >
        <Txt size={15} tone="text2" lineHeight={21} layout={{ marginTop: 8, marginBottom: 16 }}>
          {'SMOU has sent you a code. Type it here to finish logging in.'}
        </Txt>
        <Input
          key="code"
          label="Code"
          placeholder="Code"
          keyboard="number"
          contentType="oneTimeCode"
          returnKey="go"
          error={error}
          onChangeText={(text) => {
            code.current = text
            setFilled((previous) => ({ ...previous, code: text.trim() !== '' }))
          }}
          onSubmit={() => void sendCode()}
        />
        <View layout={{ marginTop: 12, alignItems: 'flex-start' }}>
          <Link
            label="Back to email and password"
            tone="text2"
            edge="start"
            onPress={() => {
              setError(undefined)
              setStep('credentials')
            }}
          />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      title="Log in"
      subtitle="Your SMOU account"
      back="close"
      footer={<Button label={busy ? 'Checking' : 'Continue'} disabled={busy || filled.email === false || filled.password === false} onPress={() => void sendCredentials()} />}
    >
      <View layout={{ gap: 14, marginTop: 8 }}>
        <Input
          key="email"
          label="Email"
          placeholder="you@example.com"
          keyboard="email"
          contentType="username"
          returnKey="next"
          defaultValue={email.current}
          onChangeText={(text) => {
            email.current = text
            setFilled((previous) => ({ ...previous, email: text.trim() !== '' }))
          }}
          onSubmit={() => passwordField.current?.focus()}
        />
        <Input
          key="password"
          inputRef={passwordField}
          label="Password"
          placeholder="Password"
          secure
          contentType="password"
          returnKey="go"
          error={error}
          onChangeText={(text) => {
            password.current = text
            setFilled((previous) => ({ ...previous, password: text !== '' }))
          }}
          onSubmit={() => void sendCredentials()}
        />
        <Txt size={13} tone="text3" lineHeight={18}>
          {'The same login as the SMOU app. Your password goes only to SMOU; this phone keeps the session in its Keychain.'}
        </Txt>
      </View>
    </Screen>
  )
}
