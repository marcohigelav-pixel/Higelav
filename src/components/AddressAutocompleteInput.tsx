import { MapPin } from 'lucide-react';

interface AddressAutocompleteInputProps {
  value: string;
  onChange: (address: string) => void;
  onPlacePicked?: (data: {
    formattedAddress: string;
    placeId?: string;
    lat?: number;
    lng?: number;
  }) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

/**
 * Campo de endereço simples e 100% gratuito (sem chamadas de API externa ou risco de cobrança).
 */
export function AddressAutocompleteInput({
  value,
  onChange,
  placeholder = 'Rua, número, bairro, cidade',
  required = false,
  className = '',
}: AddressAutocompleteInputProps) {
  return (
    <div className="relative">
      <MapPin className="w-4 h-4 text-quiet absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full min-h-[46px] pl-10 pr-4 rounded-2xl bg-slate-500/10 border app-border text-sm text-body focus:outline-none focus:ring-2 focus:ring-[#02AAFE] ${className}`}
      />
    </div>
  );
}
