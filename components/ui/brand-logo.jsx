import Link from 'next/link';
import { BookOpenCheck } from 'lucide-react';
import { cn } from '@/lib/utils/format';
import { APP_NAME } from '@/lib/constants/platform';

export function BrandLogo({ href = '/', showText = true, className }) {
  const content = (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
        <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      {showText && (
        <span className="font-display text-lg font-bold tracking-tight text-foreground">
          {APP_NAME}
          <span className="ml-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
            IELTS
          </span>
        </span>
      )}
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
      {content}
    </Link>
  );
}
