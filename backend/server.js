
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import session from 'express-session'
import passport from 'passport'
import { Strategy as GoogleStrategy } from 'passport-google-oauth20'
import { Strategy as GitHubStrategy } from 'passport-github2'
import { callJobTool } from './jobMcp.js'

const app = express()
const PORT = process.env.PORT || 3001

// ── Middleware ───────────────────────────────────────────────

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}))

app.use(express.json())

app.use(session({
  secret: process.env.SESSION_SECRET || 'ark-development-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    maxAge: 24 * 60 * 60 * 1000,
  },
}))

app.use(passport.initialize())
app.use(passport.session())

// ── Passport Session ────────────────────────────────────────

passport.serializeUser((user, done) => {
  done(null, user)
})

passport.deserializeUser((user, done) => {
  done(null, user)
})

// ── Google OAuth ────────────────────────────────────────────

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL:
          `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/auth/google/callback`,
      },
      (accessToken, refreshToken, profile, done) => {
        return done(null, {
          id: profile.id,
          name: profile.displayName,
          email: profile.emails?.[0]?.value,
          photo: profile.photos?.[0]?.value,
          provider: 'google',
        })
      }
    )
  )
}

// ── GitHub OAuth ───────────────────────────────────────────

if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL:
          `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/auth/github/callback`,
        scope: ['user:email'],
      },
      (accessToken, refreshToken, profile, done) => {
        return done(null, {
          id: profile.id,
          name: profile.displayName || profile.username,
          email: profile.emails?.[0]?.value || null,
          photo: profile.photos?.[0]?.value,
          provider: 'github',
        })
      }
    )
  )
}

// ── Google Login ────────────────────────────────────────────

app.get('/api/auth/google', passport.authenticate('google', {
  scope: ['profile', 'email'],
}))

app.get(
  '/api/auth/google/callback',
  passport.authenticate('google', { failureRedirect: '/' }),
  (req, res) => {
    res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173')
  }
)

// ── GitHub Login ───────────────────────────────────────────

app.get('/api/auth/github', passport.authenticate('github'))

app.get(
  '/api/auth/github/callback',
  passport.authenticate('github', { failureRedirect: '/' }),
  (req, res) => {
    res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173')
  }
)

// ── Authentication API ──────────────────────────────────────

app.get('/api/auth/me', (req, res) => {
  if (req.isAuthenticated()) {
    return res.json({ user: req.user })
  }

  res.json({ user: null })
})

app.post('/api/auth/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' })
    }

    req.session.destroy(() => {
      res.clearCookie('connect.sid')
      res.json({ success: true })
    })
  })
})

// ── Health Check ────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Ark backend is running',
  })
})

// ── Ark Job Discovery MCP API ───────────────────────────────

app.post('/api/jobs/search', async (req, res) => {
  try {
    const result = await callJobTool('search_jobs', req.body)
    res.json(result)
  } catch (error) {
    console.error('Job search error:', error)
    res.status(500).json({ error: 'Job search failed' })
  }
})

app.post('/api/jobs/details', async (req, res) => {
  try {
    const result = await callJobTool('get_job_details', req.body)
    res.json(result)
  } catch (error) {
    console.error('Job details error:', error)
    res.status(500).json({ error: 'Could not fetch job details' })
  }
})

app.post('/api/jobs/rank', async (req, res) => {
  try {
    const result = await callJobTool('rank_jobs', req.body)
    res.json(result)
  } catch (error) {
    console.error('Job ranking error:', error)
    res.status(500).json({ error: 'Job ranking failed' })
  }
})

// ── Start Server ───────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`Ark backend running on http://localhost:${PORT}`)
})
