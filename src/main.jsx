import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

// Shim for window.storage (multiplayer rooms) — uses localStorage
window.storage = {
  async set(key, value) {
    try {
      localStorage.setItem(key, value)
    } catch (e) {}
  },
  async get(key) {
    try {
      const value = localStorage.getItem(key)
      return value != null ? { value } : null
    } catch (e) {
      return null
    }
  },
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
