import { defineRailway, mysql, project, service } from 'railway'

export default defineRailway(ctx => {
  const database = mysql('MySQL')
  const api = service('AquaYatra API', {
    env: {
      HOST: '0.0.0.0',
      DATABASE_URL: database.env.MYSQL_URL,
      AQUAYATRA_JWT_SECRET: ctx.shared.AQUAYATRA_JWT_SECRET,
      AQUAYATRA_ALLOWED_ORIGINS: ctx.shared.AQUAYATRA_ALLOWED_ORIGINS,
    },
    preDeploy: 'npm run db:deploy',
    start: 'node dist/server.js',
    healthcheck: '/api/v1/health',
    healthcheckTimeout: 120,
  })
  return project('AquaYatra', { resources: [database, api] })
})
