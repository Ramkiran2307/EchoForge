import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { AppProvider } from './context/AppContext'
import Calls from './pages/Calls'
import CustomerDetail from './pages/CustomerDetail'
import Home from './pages/Home'
import Khata from './pages/Khata'
import Login from './pages/Login'
import Passport from './pages/Passport'
import Settings from './pages/Settings'
import Stock from './pages/Stock'

// HashRouter keeps deep links working on any static host without server rewrites.
export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route element={<AppShell />}>
            <Route path="/home" element={<Home />} />
            <Route path="/khata" element={<Khata />} />
            <Route path="/khata/:id" element={<CustomerDetail />} />
            <Route path="/stock" element={<Stock />} />
            <Route path="/calls" element={<Calls />} />
            <Route path="/passport" element={<Passport />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AppProvider>
  )
}
