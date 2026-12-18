import React from 'react';
import { cn } from '@/utils/cn';

export function PageContainer({ children, className }) {
  return (
    <main className={cn('max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans', className)}>
      {children}
    </main>
  );
}
