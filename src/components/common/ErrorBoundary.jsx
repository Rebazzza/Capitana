import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('Error inesperado en la aplicación:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-capitana-surface text-capitana-navy flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white border border-outline-variant p-8 text-center shadow-lg flex flex-col items-center gap-4">
            <h1 className="font-display text-xl font-extrabold text-capitana-navy">
              Ocurrió un error inesperado
            </h1>
            <p className="text-sm text-on-surface-variant">
              Recarga la página para volver a la tienda. Si el problema continúa, contáctanos por
              WhatsApp.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-capitana-purple text-white px-6 py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors cursor-pointer"
            >
              Recargar página
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
