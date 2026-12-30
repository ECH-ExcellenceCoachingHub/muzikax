'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import ItecPayPayment from '../components/ItecPayPayment'

interface PaymentData {
  trackId: string
  trackTitle: string
  price: number
  audioUrl?: string
}

interface PaymentContextType {
  showPayment: (data: PaymentData) => void
  hidePayment: () => void
  isPaymentVisible: boolean
  paymentData: PaymentData | null
}

const PaymentContext = createContext<PaymentContextType | undefined>(undefined)

export function PaymentProvider({ children }: { children: ReactNode }) {
  const [isPaymentVisible, setIsPaymentVisible] = useState(false)
  const [paymentData, setPaymentData] = useState<PaymentData | null>(null)

  const showPayment = (data: PaymentData) => {
    setPaymentData(data)
    setIsPaymentVisible(true)
  }

  const hidePayment = () => {
    setIsPaymentVisible(false)
    setPaymentData(null)
  }

  // Code outside React (the player's preview limit and download button) asks for
  // the checkout with this event; the provider is always mounted, so it is never missed
  useEffect(() => {
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<PaymentData>).detail
      if (!detail?.trackId || !(detail.price > 0)) return
      setPaymentData(detail)
      setIsPaymentVisible(true)
    }
    window.addEventListener('requestTrackPayment', onRequest)
    return () => window.removeEventListener('requestTrackPayment', onRequest)
  }, [])

  const handleSuccess = (downloadLink: string) => {
    hidePayment()
    // Trigger global success event
    window.dispatchEvent(new CustomEvent('paymentSuccess', {
      detail: { downloadLink, trackId: paymentData?.trackId }
    }))
  }

  return (
    <PaymentContext.Provider value={{
      showPayment,
      hidePayment,
      isPaymentVisible,
      paymentData
    }}>
      {children}
      {isPaymentVisible && paymentData && (
        <ItecPayPayment
          trackId={paymentData.trackId}
          trackTitle={paymentData.trackTitle}
          price={paymentData.price}
          onClose={hidePayment}
          onSuccess={handleSuccess}
        />
      )}
    </PaymentContext.Provider>
  )
}

export function usePayment() {
  const context = useContext(PaymentContext)
  if (context === undefined) {
    // Return a default context during server-side rendering or when not in Provider
    if (typeof window === 'undefined') {
      // Server-side rendering - return minimal context
      return {
        showPayment: () => {},
        hidePayment: () => {},
        isPaymentVisible: false,
        paymentData: null
      };
    }
    throw new Error('usePayment must be used within a PaymentProvider')
  }
  return context
}