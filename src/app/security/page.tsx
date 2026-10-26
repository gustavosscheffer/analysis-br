import { redirect } from 'next/navigation';

// The security analysis now lives on the home page.
export default function SecurityPage() {
  redirect('/?fator=violence');
}
