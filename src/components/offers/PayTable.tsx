import { rupees, type PayBreakup } from '@/lib/offers/pay'

export default function PayTable({ pay }: { pay: PayBreakup }) {
  const rows: [string, number, 'line' | 'total'][] = [
    ['Basic', pay.basic, 'line'],
    ['HRA', pay.hra, 'line'],
    ['Special allowance', pay.specialAllowance, 'line'],
    ['Gross', pay.gross, 'total'],
    ['Annual bonus', pay.annualBonus, 'line'],
    ['Performance bonus', pay.performanceBonus, 'line'],
    [pay.pf === 'flat' ? 'Employer PF (flat)' : 'Employer PF (12%)', pay.employerPf, 'line'],
    ['Employer ESI', pay.employerEsi, 'line'],
    ['CTC', pay.ctc, 'total'],
  ]
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-gray-400 border-b border-gray-800">
          <th className="text-left font-medium py-2">Part</th>
          <th className="text-right font-medium py-2 pl-4 whitespace-nowrap">Per month</th>
          <th className="text-right font-medium py-2 pl-4 whitespace-nowrap">Per year</th>
        </tr>
      </thead>
      <tbody>
        {rows.filter(([, amount, kind]) => amount > 0 || kind === 'total').map(([label, amount, kind]) => (
          <tr key={label} className={kind === 'total' ? 'font-semibold text-white border-y border-gray-800' : 'text-gray-300'}>
            <td className="py-2">{label}</td>
            <td className="py-2 pl-4 text-right tabular-nums whitespace-nowrap">{rupees(Math.round(amount / 12))}</td>
            <td className="py-2 pl-4 text-right tabular-nums whitespace-nowrap">{rupees(amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
