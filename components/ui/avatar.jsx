import { cn, getInitials } from '@/lib/utils/format';

export function Avatar({ src, name, email, size = 'md', className }) {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-16 w-16 text-xl',
    xl: 'h-24 w-24 text-2xl',
  };

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name || email || 'User avatar'}
        referrerPolicy="no-referrer"
        className={cn(
          'rounded-full object-cover border border-border bg-muted shrink-0',
          sizes[size] || sizes.md,
          className
        )}
      />
    );
  }

  return (
    <div
      aria-label={name || email || 'User avatar'}
      className={cn(
        'flex items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-violet-600 font-semibold text-white shrink-0',
        sizes[size] || sizes.md,
        className
      )}
    >
      {getInitials(name, email)}
    </div>
  );
}
