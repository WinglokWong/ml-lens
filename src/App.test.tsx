import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('shows login when there is no active session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ code: 40101, message: '未登录', data: null }) }))
    render(<App />)
    await waitFor(() => expect(screen.getByRole('heading', { name: '欢迎回来' })).toBeInTheDocument())
    expect(screen.getByRole('button', { name: '进入实验室 →' })).toBeInTheDocument()
  })
})
