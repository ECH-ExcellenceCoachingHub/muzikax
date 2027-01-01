'use client';

import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import Navbar from './Navbar';
import MobileNavbar from './MobileNavbar';
import { showsSiteNavbar } from './siteChrome';

export default function ConditionalNavbar() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  
  useEffect(() => {
    setMounted(true);
  }, []);
  
  // Return null until mounted to avoid hydration mismatches
  // with auth and language states in the navbar subcomponents
  if (!mounted) {
    return null;
  }
  
  // Hide navbar on player page and admin routes
  if (!showsSiteNavbar(pathname)) {
    return null;
  }
  
  return (
    <>
      <div className="hidden md:block">
        <Navbar />
      </div>
      <MobileNavbar />
    </>
  );
}