import type { ReactElement } from 'react';
import { TopProductsScreen } from '@/reports/top-products/top-products-screen';

// MOB-17: same slug as the web (`/reports/top-products`).
export default function ReportTopProducts(): ReactElement {
  return <TopProductsScreen />;
}
