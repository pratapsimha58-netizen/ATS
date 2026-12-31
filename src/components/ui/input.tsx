import { cn } from '@/lib/utils'
import { forwardRef, useId } from 'react'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, className, ...props }, ref) => {
    const autoId = useId()
    const id = props.id ?? autoId
    return (
      <div className="space-y-1.5">
        {label && <label htmlFor={id} className="block text-xs font-medium text-gray-400">{label}</label>}
        <input
          ref={ref}
          className={cn(
            'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500',
            'focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent',
            'disabled:opacity-50',
            error && 'border-red-500',
            className
          )}
          {...props}
          id={id}
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    )
  }
)
Input.displayName = 'Input'
