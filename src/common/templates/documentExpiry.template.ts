const DOCUMENT_LABELS: Record<string, string> = {
  LICENSE: 'driving licence',
  INSURANCE: 'insurance',
  TAX: 'vehicle tax',
  VEHICLE_OWNERSHIP: 'vehicle ownership document',
  CAR_INSPECTION: 'car inspection',
};

export const documentLabel = (documentType?: string | null) =>
  (documentType && DOCUMENT_LABELS[documentType]) || 'document';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Email sent when a user document is about to expire (daysUntilExpiry > 0)
 * or has already expired (daysUntilExpiry <= 0).
 */
const documentExpiryEmailTemplate = (data: {
  name?: string | null;
  documentType?: string | null;
  expiryDate?: Date | null;
  daysUntilExpiry: number;
}) => {
  const label = documentLabel(data.documentType);
  const expired = data.daysUntilExpiry <= 0;
  const dayWord = data.daysUntilExpiry === 1 ? 'day' : 'days';
  const dateText = data.expiryDate ? data.expiryDate.toISOString().split('T')[0] : '';
  const headline = expired
    ? `Your ${label} has expired`
    : `Your ${label} expires in ${data.daysUntilExpiry} ${dayWord}`;
  const body = expired
    ? `Your ${label}${dateText ? ` expired on <strong>${dateText}</strong>` : ' has expired'}. Please renew it and upload the new document in the app.`
    : `Your ${label} expires on <strong>${dateText}</strong>. Renew it before then and upload the new document in the app to keep your profile verified.`;

  return `
<html>
  <body style="margin:0;padding:0;background-color:#f4f6f9;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:10px;padding:40px;box-shadow:0 8px 25px rgba(0,0,0,0.08);">
      <h1 style="color:${expired ? '#C62828' : '#1270B7'};font-size:24px;margin:0 0 16px;">${headline}</h1>
      <p style="font-size:16px;color:#555;line-height:1.7;">Hi ${escapeHtml(data.name || 'there')},</p>
      <p style="font-size:16px;color:#555;line-height:1.7;">${body}</p>
      <p style="font-size:13px;color:#999;margin-top:32px;">You can manage your documents under Profile &rarr; Documents in PLATEChatter.</p>
    </div>
  </body>
</html>
`;
};

export default documentExpiryEmailTemplate;
