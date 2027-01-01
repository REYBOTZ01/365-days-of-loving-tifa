
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import UpdateAdmin from './UpdateAdmin.jsx'
import BirthdayEntry from './birthday/BirthdayEntry.jsx'
import './styles.css'

const isUpdateAdmin = window.location.pathname === '/update-admin'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isUpdateAdmin ? <UpdateAdmin /> : <><App /><BirthdayEntry /></>}
  </React.StrictMode>
)
