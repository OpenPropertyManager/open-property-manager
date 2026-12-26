type Payment = { id: string; status: string; amount: { currency: string; value: string }; description: string; redirectUrl: string; webhookUrl: string; locale: string; metadata: { org: string; invoiceId: string } };
export function fakePay(port?: number): Promise<{ url: string; payments: Map<string, Payment>; pay: (id: string, change?: object) => Payment; close: () => void }>;
