const json = (schema: object) => ({ 'application/json': { schema } })
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const error = (description: string) => ({ description, content: json(ref('Error')) })
const list = (name: string) => json({
  type: 'object',
  required: ['items'],
  properties: { items: { type: 'array', items: ref(name) } },
})
const stringObject = (...keys: string[]) => ({
  type: 'object',
  required: keys,
  properties: Object.fromEntries(keys.map(key => [key, { type: 'string' }])),
})
const pageParameter = { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 9999, default: 1 } }
const secured = [{ bearerAuth: [] }]
const paginated = (name: string) => json({
  type: 'object', required: ['items', 'hasMore'],
  properties: { items: { type: 'array', items: ref(name) }, hasMore: { type: 'boolean' } },
})
const idParameter = (name: string, format?: string) => ({ name, in: 'path', required: true, schema: { type: 'string', format } })
const dateTime = { type: 'string', format: 'date-time' }
const price = { type: 'string', description: 'INR decimal amount, fixed to two decimal places.' }
const privateErrors = { 401: error('Authentication required'), 403: error('Customer role required') }
const dashboardErrors = {
  400: error('Invalid input'), 401: error('Authentication required'), 403: error('Required role or operator approval missing'),
  404: error('Record not found or outside the current scope'), 409: error('The requested change conflicts with the current state'),
}
const dashboardResponse = (summary: string, success = 200, parameters: object[] = [], schema?: object) => ({
  summary, security: secured, parameters,
  ...(schema ? { requestBody: { required: true, content: json(schema) } } : {}),
  responses: { [success]: { description: success === 204 ? 'Removed' : 'Successful operation' }, ...dashboardErrors },
})
const dashboardId = [idParameter('id')]
const dashboardFleetFields = {
  name: { type: 'string', minLength: 2, maxLength: 100 },
  description: { type: 'string', minLength: 5, maxLength: 500 },
  amenities: { type: 'string', maxLength: 300 },
  capacity: { type: 'integer', minimum: 1, maximum: 100 },
}
const object = (properties: Record<string, object>) => ({
  type: 'object', additionalProperties: false, required: Object.keys(properties), properties,
})
const dashboardPaths = {
  '/api/v1/dashboard/application': {
    get: dashboardResponse('Read the current account’s operator application'),
    post: dashboardResponse('Submit or resubmit an operator application', 201, [], object({ business: { type: 'string', minLength: 2, maxLength: 120 } })),
  },
  '/api/v1/dashboard/operator/destinations': { get: dashboardResponse('List destinations available to operators', 200, [pageParameter]) },
  '/api/v1/dashboard/operator/fleet': {
    get: dashboardResponse('List boats owned by the current operator', 200, [pageParameter]),
    post: dashboardResponse('Add an owned boat', 201, [], object({ ...dashboardFleetFields, destinationId: { type: 'integer', minimum: 1 } })),
  },
  '/api/v1/dashboard/operator/fleet/{id}': { patch: dashboardResponse('Edit an owned boat', 200, dashboardId, object(dashboardFleetFields)) },
  '/api/v1/dashboard/operator/fleet/{id}/archive': { post: dashboardResponse('Archive an owned boat and preserve its reservation history', 204, dashboardId) },
  '/api/v1/dashboard/operator/fleet/{id}/schedule': {
    get: dashboardResponse('List upcoming departures for an owned boat', 200, dashboardId),
    post: dashboardResponse('Add a priced departure', 201, dashboardId, object({ startAt: dateTime, endAt: dateTime, price })),
  },
  '/api/v1/dashboard/operator/fleet/{id}/schedule/{slotId}': {
    delete: dashboardResponse('Remove an owned, unbooked future departure', 204, [...dashboardId, idParameter('slotId')]),
  },
  '/api/v1/dashboard/admin/applications': { get: dashboardResponse('List operator applications', 200, [pageParameter]) },
  '/api/v1/dashboard/admin/applications/{id}': {
    patch: dashboardResponse('Approve or reject a pending application', 200, [idParameter('id', 'uuid')], object({ status: { enum: ['APPROVED', 'REJECTED'] } })),
  },
  '/api/v1/dashboard/admin/users': { get: dashboardResponse('List users and current roles', 200, [pageParameter]) },
  '/api/v1/dashboard/admin/destinations': { get: dashboardResponse('List editable destination guides', 200, [pageParameter]) },
  '/api/v1/dashboard/admin/destinations/{id}': { patch: dashboardResponse('Edit destination guide content', 200, dashboardId, stringObject('name', 'description', 'detail')) },
  '/api/v1/dashboard/admin/audit': { get: dashboardResponse('Read administrator audit history', 200, [pageParameter]) },
  '/api/v1/dashboard/admin/payments': { get: dashboardResponse('List test orders, captures and cases needing reconciliation', 200, [pageParameter]) },
  ...Object.fromEntries(['admin', 'operator'].flatMap(role => [
    [`/api/v1/dashboard/${role}/bookings`, { get: dashboardResponse('List bookings within the current role scope', 200, [pageParameter]) }],
    [`/api/v1/dashboard/${role}/bookings/{id}/cancel`, { post: dashboardResponse('Cancel a scoped reservation before departure', 200, [idParameter('id', 'uuid')]) }],
    [`/api/v1/dashboard/${role}/analytics`, { get: dashboardResponse('Report confirmed test payments, reservation value and scheduled boat-hour occupancy') }],
  ])),
}
const travelPaths = {
  '/api/v1/planner': { post: {
    summary: 'Build a guide-based itinerary with Groq or local fallback',
    requestBody: { required: true, content: json(object({
      region: { type: 'string', maxLength: 80 }, days: { type: 'integer', minimum: 1, maximum: 5 },
      guests: { type: 'integer', minimum: 1, maximum: 100 }, pace: { enum: ['relaxed', 'balanced', 'active'] },
    })) },
    responses: { 200: { description: 'Itinerary with source and a list of days' }, 400: error('Invalid trip inputs'),
      404: error('Destination guide not found'), 429: error('Rate limit exceeded') },
  } },
  '/api/v1/bookings/{id}/payment/order': { post: dashboardResponse('Create or reuse the reservation’s test order', 200, [idParameter('id', 'uuid')]) },
  '/api/v1/bookings/{id}/payment/verify': { post: dashboardResponse(
    'Verify checkout signature and reconcile the Razorpay capture', 200, [idParameter('id', 'uuid')],
    object({ orderId: { type: 'string' }, paymentId: { type: 'string' }, signature: { type: 'string', pattern: '^[a-fA-F0-9]{64}$' } }),
  ) },
  '/api/v1/webhooks/razorpay': { post: {
    summary: 'Process a signed Razorpay test payment.captured event',
    parameters: [{ name: 'X-Razorpay-Signature', in: 'header', required: true, schema: { type: 'string' } }],
    requestBody: { required: true, content: json({ type: 'object' }) },
    responses: { 204: { description: 'Delivered or previously processed' }, 400: error('Invalid signature or payload'), 503: error('Webhook unavailable') },
  } },
  '/api/v1/bookings/{id}/ticket': { post: dashboardResponse('Issue or retrieve an owned booking’s digital ticket', 200, [idParameter('id', 'uuid')]) },
  '/api/v1/tickets/verify/{token}': { get: {
    summary: 'Check whether an opaque ticket token is valid',
    parameters: [idParameter('token')],
    responses: { 200: { description: 'Valid ticket with trip details' }, 404: error('Ticket invalid, expired or cancelled') },
  } },
  '/api/v1/notifications': { get: dashboardResponse('Read the latest 50 booking notifications for the current account') },
  '/api/v1/notifications/read': { post: dashboardResponse('Mark the current account’s notifications as read', 204) },
}
const credentials = {
  type: 'object', required: ['email', 'password'], additionalProperties: false,
  properties: { email: { type: 'string', format: 'email', maxLength: 254 }, password: { type: 'string', format: 'password', description: 'At most 72 UTF-8 bytes.' } },
}

export const openapi = {
  openapi: '3.1.0',
  info: { title: 'AquaYatra API', version: '0.1.0' },
  paths: {
    '/api/v1/wishlist': { get: dashboardResponse('List the current account’s saved boats') },
    '/api/v1/wishlist/{slug}': {
      put: dashboardResponse('Save a boat to the current account’s wishlist', 204, [idParameter('slug')]),
      delete: dashboardResponse('Remove a boat from the current account’s wishlist', 204, [idParameter('slug')]),
    },
    '/api/v1/boats/{slug}/reviews': { get: {
      summary: 'Get rating average, count and recent verified reviews',
      parameters: [idParameter('slug')],
      responses: { 200: { description: 'Rating and review summary' }, 404: error('Boat not found') },
    } },
    '/api/v1/bookings/{id}/review': { post: dashboardResponse(
      'Review an owned, completed reservation once', 201, [idParameter('id', 'uuid')],
      object({ rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string', minLength: 1, maxLength: 1000 } }),
    ) },
    ...dashboardPaths,
    ...travelPaths,
    '/api/v1/boats': { get: {
      summary: 'Discover private boats by name, destination and group size',
      parameters: [pageParameter,
        { name: 'q', in: 'query', schema: { type: 'string', maxLength: 100 } },
        { name: 'region', in: 'query', schema: { type: 'string' } },
        { name: 'guests', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
      ],
      responses: { 200: { description: 'Boat search results', content: paginated('Boat') }, 400: error('Invalid query') },
    } },
    '/api/v1/boats/{slug}/availability': { get: {
      summary: 'Get boat details and the next 60 scheduled departures',
      parameters: [idParameter('slug')],
      responses: { 200: { description: 'Boat and departure availability', content: json({
        type: 'object', properties: { boat: ref('Boat'), slots: { type: 'array', items: ref('AvailabilitySlot') } },
      }) }, 400: error('Invalid slug'), 404: error('Boat not found') },
    } },
    '/api/v1/bookings': {
      get: {
        summary: 'List the current customer’s reservations and cancellations',
        security: secured, parameters: [pageParameter],
        responses: { 200: { description: 'Booking history', content: paginated('Booking') }, 400: error('Invalid page'), 401: error('Authentication required') },
      },
      post: {
        summary: 'Reserve a whole boat using an idempotency key',
        security: secured,
        requestBody: { required: true, content: json(ref('BookingInput')) },
        responses: {
          201: { description: 'Reserved', content: json(ref('Booking')) },
          200: { description: 'Replayed reservation', content: json(ref('Booking')) },
          400: error('Invalid reservation or capacity exceeded'), ...privateErrors,
          404: error('Slot not found'), 409: error('Slot closed, unavailable or request key reused'),
        },
      },
    },
    '/api/v1/bookings/{id}/cancel': { post: {
      summary: 'Cancel an owned reservation before departure',
      security: secured, parameters: [idParameter('id', 'uuid')],
      responses: { 200: { description: 'Cancelled reservation', content: json(ref('Booking')) },
        400: error('Invalid booking ID'), 401: error('Authentication required'), 404: error('Booking not found'), 409: error('Departure already started') },
    } },
    '/api/v1/catalog/regions': { get: {
      summary: 'List Indian states and union territories',
      responses: { 200: { description: 'Regions', content: list('Region') } },
    } },
    '/api/v1/catalog/search': { get: {
      summary: 'Search and paginate destination guides',
      parameters: [
        ...['q', 'region', 'type', 'locality'].map(name => ({ name, in: 'query', schema: { type: 'string' } })),
        { name: 'inventory', in: 'query', schema: { enum: ['listed', 'editorial'] } },
        { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
      ],
      responses: { 200: { description: 'Matching destination page', content: json({
        type: 'object', properties: { items: { type: 'array', items: ref('Destination') },
          total: { type: 'integer' }, page: { type: 'integer' }, pageSize: { type: 'integer' } },
      }) }, 400: error('Invalid discovery filters') },
    } },
    '/api/v1/catalog/destinations': { get: {
      summary: 'List destination guides in editorial order',
      responses: { 200: { description: 'Destination guides', content: list('Destination') } },
    } },
    '/api/v1/health': { get: { summary: 'Check API liveness', responses: { 200: { description: 'API is running', content: json({ type: 'object', properties: { status: { const: 'UP' } } }) } } } },
    '/api/v1/auth/register': { post: {
      summary: 'Register a customer',
      requestBody: { required: true, content: json({
        ...credentials, required: [...credentials.required, 'name'],
        properties: { ...credentials.properties, password: { ...credentials.properties.password, minLength: 12 }, name: { type: 'string', minLength: 1, maxLength: 100 } },
      }) },
      responses: { 201: { description: 'Account created', content: json(ref('Session')) }, 400: error('Invalid input'), 409: error('Email already in use'), 429: error('Rate limit exceeded') },
    } },
    '/api/v1/auth/login': { post: {
      summary: 'Sign in', requestBody: { required: true, content: json(credentials) },
      responses: { 200: { description: 'Signed in', content: json(ref('Session')) }, 400: error('Invalid input'), 401: error('Invalid credentials'), 429: error('Rate limit exceeded') },
    } },
    '/api/v1/auth/password/forgot': { post: {
      summary: 'Request a password reset email',
      requestBody: { required: true, content: json(stringObject('email')) },
      responses: { 202: { description: 'Request accepted' }, 400: error('Invalid input'), 429: error('Rate limit exceeded') },
    } },
    '/api/v1/auth/password/reset': { post: {
      summary: 'Reset a password using a single-use token',
      requestBody: { required: true, content: json(stringObject('token', 'password')) },
      responses: { 204: { description: 'Password updated' }, 400: error('Invalid or expired reset'), 429: error('Rate limit exceeded') },
    } },
    '/api/v1/auth/me': { get: {
      summary: 'Get the current account', security: [{ bearerAuth: [] }],
      responses: { 200: { description: 'Current account', content: json(ref('User')) }, 401: error('Missing or invalid token') },
    } },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Boat: { type: 'object', properties: {
        slug: { type: 'string' }, name: { type: 'string' }, description: { type: 'string' }, amenities: { type: 'string' },
        demo: { type: 'boolean' }, capacity: { type: 'integer' },
        destination: stringObject('name', 'regionSlug', 'image', 'alt', 'type'),
      } },
      AvailabilitySlot: { type: 'object', properties: {
        id: { type: 'integer' }, startAt: dateTime, endAt: dateTime, price, available: { type: 'boolean' },
      } },
      BookingInput: { type: 'object', additionalProperties: false, required: ['slotId', 'guests', 'requestKey'], properties: {
        slotId: { type: 'integer', minimum: 1, maximum: 2147483647 },
        guests: { type: 'integer', minimum: 1, maximum: 100 },
        requestKey: { type: 'string', format: 'uuid', description: 'Reuse for retries of the same reservation.' },
      } },
      Booking: { type: 'object', properties: {
        id: { type: 'string', format: 'uuid' }, status: { enum: ['RESERVED', 'CANCELLED'] },
        guests: { type: 'integer' }, total: price, createdAt: dateTime, paymentStatus: { enum: ['OPEN', 'PAID', 'REVIEW', null] },
        cancelledAt: { type: ['string', 'null'], format: 'date-time' },
        holdExpiresAt: { type: ['string', 'null'], format: 'date-time' },
        slot: { type: 'object', properties: {
          id: { type: 'integer' }, startAt: dateTime, endAt: dateTime,
          boat: { type: 'object', properties: { slug: { type: 'string' }, name: { type: 'string' }, demo: { type: 'boolean' } } },
        } },
      } },
      Region: stringObject('slug', 'name', 'kind'),
      Destination: {
        ...stringObject('slug', 'regionSlug', 'region', 'name', 'type', 'image', 'alt', 'description', 'detail'),
        properties: {
          ...stringObject('slug', 'regionSlug', 'region', 'name', 'type', 'image', 'alt', 'description', 'detail').properties,
          sourceUrl: { type: ['string', 'null'], format: 'uri' },
          locality: { type: ['string', 'null'] },
          sourceReviewDate: { type: ['string', 'null'], format: 'date' },
        },
      },
      Error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' } } },
      User: { type: 'object', required: ['id', 'email', 'name', 'role'], properties: { id: { type: 'string' }, email: { type: 'string' }, name: { type: 'string' }, role: { enum: ['CUSTOMER', 'OPERATOR', 'ADMIN'] } } },
      Session: { type: 'object', required: ['user', 'accessToken'], properties: { user: ref('User'), accessToken: { type: 'string' } } },
    },
  },
}
