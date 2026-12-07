export const information = {
  '/about': { title: 'About AquaYatra', summary: 'AquaYatra brings Indian waterways, destination guides and boat discovery into one place.', link: '/explore', action: 'Explore India' },
  '/faq': { title: 'Frequently asked questions', summary: 'Booking, tickets and changes to your reservation.', link: '/help', action: 'Open help centre' },
  '/help': { title: 'Help centre', summary: 'Open booking history to check a reservation, find digital tickets or see available cancellation options.', link: '/bookings', action: 'Open booking history' },
  '/contact': { title: 'Contact', summary: 'A live support inbox is pending. Start with the help centre and keep your booking reference handy.', link: '/help', action: 'Visit the help centre' },
  '/privacy': { title: 'Privacy', summary: 'The demonstration uses account details to sign you in and connects bookings to your account. Use demonstration data. A production policy and data request channel are pending review.', link: '/account', action: 'Manage your account' },
  '/terms': { title: 'Terms of use', summary: 'AquaYatra is a portfolio demonstration. Example fleet listings and test reservations do not confirm travel. Production terms are pending review.', link: '/boats', action: 'Browse demonstration boats' },
  '/refunds': { title: 'Cancellations and refunds', summary: 'Booking history shows when a reservation can be cancelled. Payments in this demonstration are for testing. A production refund policy is pending review.', link: '/bookings', action: 'View reservations' },
  '/responsible-tourism': { title: 'Responsible tourism', summary: 'Follow local access rules and crew instructions. Wear the provided flotation equipment, give wildlife space, and take waste ashore. Confirm weather, accessibility and departure details in advance.', link: '/explore', action: 'Find a destination' },
}

export function Information({ page }: { page: typeof information[keyof typeof information] }) {
  return <section className="shell collection information-page">
    <h1>{page.title}</h1>
    <p>{page.summary}</p>
    {page === information['/faq'] && <div className="dashboard-panel">
      <details><summary>Which experiences can I book?</summary><p>Look for a boat with a selectable departure. Editorial guides describe places to visit. Available demonstration boats are labelled in the fleet.</p></details>
      <details><summary>Where do I find my ticket?</summary><p>Sign in and open booking history. Eligible reservations offer a digital ticket with a verification code.</p></details>
      <details><summary>How do I cancel a reservation?</summary><p>Open your booking history and use the cancellation action when it is available.</p></details>
    </div>}
    <a className="button" href={page.link}>{page.action}</a>
  </section>
}
