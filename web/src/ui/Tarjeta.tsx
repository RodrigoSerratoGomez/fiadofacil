import type { ComponentProps } from 'react';

export function Tarjeta({ className = '', ...props }: ComponentProps<'article'>) {
  return (
    <article
      className={`flex flex-col gap-2 rounded-xl border border-borde bg-superficie px-3.5 py-3 lg:px-4 lg:py-3.5 ${className}`}
      {...props}
    />
  );
}
