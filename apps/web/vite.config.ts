import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// O front chama /api/* e o Vite repassa para a API Nest (porta 3000).
// O Host original é mantido para que a API trate as chamadas como mesma origem (cookie de sessão + CSRF).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: false },
    },
  },
})
