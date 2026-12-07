# Security

The Express API uses JWT, BCrypt, Zod, Helmet, configured CORS and rate limiting. Administrative and operator operations require server-side role and ownership checks. Booking writes serialize inventory operations on the boat row. Keep test provider keys in ignored environment configuration.

Release verification remains open for password recovery, provider callbacks, full browser security regression and a production privacy review. Send security findings through the workspace owner's private communication channel. Exclude credentials and real booking data.


## Release sprint verification

Verification credentials and the review fixtures are under the ignored verification cache. The published environment template contains blank secret fields. The compromised Groq key still requires revocation by its owner. Run provider checks only with replacement credentials in ignored configuration, and retain Razorpay test mode.

Recovery links carry opaque tokens in the URL fragment. Token digests expire after 30 minutes. The reset request returns a neutral result and performs email delivery asynchronously. The reset transaction consumes the token and invalidates sessions through the user's session version. The old Groq key still requires revocation. Native development loads the Groq key from the ignored backend environment file or the injected process environment.
