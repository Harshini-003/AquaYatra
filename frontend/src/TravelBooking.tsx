import { useEffect, useState } from 'react'
import { ApiError, api } from './api'
import { hasSession } from './Account'
import { authenticatedApi } from './travel-api'

type Order = { orderId: string; amount: number; currency: 'INR'; keyId: string }
type ProviderResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
type Ticket = { token: string; boat: string; startAt: string; endAt: string; guests: number; demo: boolean }
type Notice = { id: number; kind: string; createdAt: string; readAt: string | null; booking: { slot: { boat: { name: string } } } }

const time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
const noticeLabels: Record<string, string> = {
  RESERVED: 'Reservation confirmed', CANCELLED: 'Reservation cancelled',
  PAYMENT_RECEIVED: 'Razorpay test payment received', PAYMENT_REVIEW: 'Test payment requires reconciliation',
}
const errorText = (error: unknown) => error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'AquaYatra is temporarily unavailable.'

type CheckoutOptions = {
  key: string; order_id: string; amount: number; currency: string; name: string; description: string;
  handler: (result: ProviderResult) => void; modal: { ondismiss: () => void };
}
declare global {
  interface Window { Razorpay?: new (options: CheckoutOptions) => { open(): void } }
}

let checkoutScript: Promise<void> | undefined
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve()
  if (!checkoutScript) {
    checkoutScript = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.async = true
      const fail = () => {
        window.clearTimeout(timer)
        script.remove()
        reject(new Error('Razorpay Checkout could not load. Try again shortly.'))
      }
      const timer = window.setTimeout(fail, 10000)
      script.onload = () => { window.clearTimeout(timer); if (window.Razorpay) resolve(); else fail() }
      script.onerror = fail
      document.head.append(script)
    }).catch(error => { checkoutScript = undefined; throw error })
  }
  return checkoutScript
}

export function Checkout({ id }: { id: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ProviderResult>()
  const [status, setStatus] = useState('')

  async function verify(data: ProviderResult) {
    setBusy(true)
    setError('')
    setResult(data)
    try {
      const response = await authenticatedApi<{ status: 'PAID' | 'REVIEW' }>(`/bookings/${id}/payment/verify`, 'POST', {
        orderId: data.razorpay_order_id, paymentId: data.razorpay_payment_id, signature: data.razorpay_signature,
      })
      setResult(undefined)
      setStatus(response.status)
    } catch (problem) {
      setError(errorText(problem))
    } finally {
      setBusy(false)
    }
  }

  async function checkout() {
    setBusy(true)
    setError('')
    try {
      const order = await authenticatedApi<Order>(`/bookings/${id}/payment/order`, 'POST')
      await loadCheckout()
      if (!window.Razorpay) throw new Error('Razorpay Checkout is unavailable.')
      new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
        name: 'AquaYatra', description: 'Test-mode boat reservation',
        handler: data => { void verify(data) },
        modal: { ondismiss: () => setBusy(false) },
      }).open()
    } catch (problem) {
      setError(errorText(problem))
      setBusy(false)
    }
  }

  return <section className="shell collection dashboard"><p className="kicker"><span /> Razorpay test mode</p><h1>Reservation checkout</h1>
    <section className="dashboard-panel"><p>This test checkout uses Razorpay test payment methods.</p>
      {!hasSession() ? <a className="button" href="/account">Sign in</a> : status === 'PAID' ?
        <><p role="status">Test payment confirmed.</p><a className="button" href={`/booking-ticket/${id}`}>Open digital ticket</a></> :
        status === 'REVIEW' ? <p role="status">The test capture requires reconciliation. Check your booking history.</p> :
        <button type="button" className="button" disabled={busy} onClick={() => result ? void verify(result) : void checkout()}>
          {busy ? 'Working…' : result ? 'Retry verification' : 'Open test checkout'}
        </button>}
      {error && <p role="alert" className="account-error">{error}</p>}
      <div className="booking-actions"><a className="text-link" href="/bookings">Back to booking history</a></div>
    </section>
  </section>
}

function TripDetails({ ticket }: { ticket: Omit<Ticket, 'token'> }) {
  return <><h2>{ticket.boat}</h2><p>{time.format(new Date(ticket.startAt))} IST · {ticket.guests} guests</p>{ticket.demo && <p>Demo reservation</p>}</>
}

export function DigitalTicket({ id }: { id: string }) {
  const signedIn = hasSession()
  const [ticket, setTicket] = useState<Ticket>()
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!signedIn) return
    const controller = new AbortController()
    void authenticatedApi<Ticket>(`/bookings/${id}/ticket`, 'POST', undefined, controller.signal)
      .then(async value => {
        const { default: QRCode } = await import('qrcode')
        const image = await QRCode.toDataURL(`${location.origin}/ticket/${value.token}`, { width: 300, margin: 3 })
        if (!controller.signal.aborted) { setTicket(value); setQr(image) }
      }).catch(problem => { if (!controller.signal.aborted) setError(errorText(problem)) })
    return () => controller.abort()
  }, [id, signedIn])
  return <section className="shell collection dashboard digital-ticket"><h1>Digital ticket</h1><section className="dashboard-panel">
    {!signedIn ? <a className="button" href="/account">Sign in</a> : error ? <p role="alert" className="account-error">{error}</p> :
      ticket ? <><TripDetails ticket={ticket} /><img className="ticket-qr" src={qr} alt="QR code for booking verification" width="300" height="300" />
        <div className="booking-actions">
          <a className="text-link" href={`/ticket/${ticket.token}`}>Open ticket verification</a>
          <button className="button" type="button" onClick={() => window.print()}>Print or save as PDF</button>
        </div></> : <p role="status">Preparing your ticket…</p>}
    <div className="booking-actions"><a className="text-link" href="/bookings">Back to booking history</a></div>
  </section></section>
}

export function TicketCheck({ token }: { token: string }) {
  const [ticket, setTicket] = useState<Omit<Ticket, 'token'>>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    void api<Omit<Ticket, 'token'>>(`/tickets/verify/${token}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setTicket(data) })
      .catch(problem => { if (!controller.signal.aborted) setError(errorText(problem)) })
    return () => controller.abort()
  }, [token])
  return <section className="shell collection dashboard"><h1>Ticket verification</h1><section className="dashboard-panel">
    {error ? <p role="alert" className="account-error">{error}</p> :
      ticket ? <><p role="status">Valid AquaYatra ticket</p><TripDetails ticket={ticket} /></> : <p role="status">Checking ticket…</p>}
  </section></section>
}

export function Notifications() {
  const signedIn = hasSession()
  const [items, setItems] = useState<Notice[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!signedIn) return
    const controller = new AbortController()
    void authenticatedApi<{ items: Notice[] }>('/notifications', 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setItems(data.items) })
      .catch(problem => { if (!controller.signal.aborted) setError(errorText(problem)) })
    return () => controller.abort()
  }, [signedIn])

  async function markRead() {
    setBusy(true)
    setError('')
    try {
      await authenticatedApi('/notifications/read', 'POST')
      setItems(previous => previous?.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })))
    } catch (problem) { setError(errorText(problem)) }
    finally { setBusy(false) }
  }

  return <section className="shell collection dashboard"><h1>Booking notifications</h1><section className="dashboard-panel">
    {error && <p role="alert" className="account-error">{error}</p>}
    {!signedIn ? <a className="button" href="/account">Sign in</a> : !items ? !error && <p role="status">Loading notifications…</p> :
      !items.length ? <p>No booking notifications yet.</p> : <>
        <button className="button" type="button" disabled={busy || items.every(item => item.readAt)} onClick={() => void markRead()}>Mark all as read</button>
        <div className="dashboard-rows">{items.map(item => <article key={item.id}>
          <h3>{noticeLabels[item.kind] ?? 'Booking update'}</h3><p>{item.booking.slot.boat.name} · {time.format(new Date(item.createdAt))} IST{!item.readAt && ' · Unread'}</p>
        </article>)}</div>
      </>}
    <div className="booking-actions"><a className="text-link" href="/bookings">View booking history</a></div>
  </section></section>
}
