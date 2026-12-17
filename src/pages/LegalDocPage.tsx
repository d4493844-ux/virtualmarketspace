import { Link } from 'react-router-dom';

// Change these if your details change.
const COMPANY = 'Mobtech Synergies Ltd';
const REG = 'RC-7477445';
const ADDRESS = 'Ajah, Lagos, Nigeria';
const CONTACT_EMAIL = 'mobtechsincorporate@gmail.com';
const EFFECTIVE = '17 December 2026';

type Section = { h: string; p?: string[]; ul?: string[] };

const PRIVACY: Section[] = [
  { h: 'Who we are', p: [
    `Virtual Market Space ("VMS", "we", "us") is a product of ${COMPANY} (${REG}), ${ADDRESS}. VMS is a social marketplace where people discover products through short videos and photos, buy from sellers near them, pay from an in-app wallet, and get orders delivered by riders.`,
    'This policy explains what personal information we collect, why, who we share it with, and the choices you have. We handle personal data in line with the Nigeria Data Protection Act 2023.'] },
  { h: 'Information we collect', ul: [
    'Account details: your name, email address and password (passwords are handled by our authentication provider and are never stored in readable form). If you use Continue with Google, we receive your name, email address and profile picture from Google.',
    'Profile and content: your profile information, posts, photos, videos, comments, product listings, reviews and the messages you send on VMS.',
    'Location: your approximate or precise location when you allow it, used to show sellers near you and to calculate delivery fees. Sellers may pin a shop location. Delivery addresses and phone numbers you give at checkout.',
    'Orders and payments: what you buy or sell, amounts, delivery details, wallet balance and transaction history. Card and bank details are collected and processed by our payment provider, Paystack. We do not store full card numbers.',
    'Verification details: if you apply as a seller or rider, we may ask for identity information such as your NIN and a face check, so we can keep the marketplace safe.',
    'Device and usage data: basic technical information such as device type, app activity and error logs, used to keep VMS working and secure.'] },
  { h: 'How we use your information', ul: [
    'To create and run your account and sign you in.',
    'To show you the Market Floor, sellers near you, and relevant content.',
    'To process orders, hold and release payments, calculate delivery fees and arrange delivery.',
    'To verify sellers and riders, prevent fraud and enforce our Terms.',
    'To send service messages such as confirmation emails, order updates and security alerts.',
    'To provide support, fix problems and improve VMS.'] },
  { h: 'Google user data', p: [
    'When you sign in with Google, we use your name, email address and profile picture only to create your VMS account and sign you in. We do not sell this data, use it for advertising, or share it with anyone except the service providers that run VMS for us.'] },
  { h: 'Who we share information with', ul: [
    'Other users, as needed to complete an order. For example, a seller and a rider see the buyer\'s name, phone number and drop-off address for that order.',
    'Service providers that run VMS for us: Supabase (database, sign-in and file storage), Paystack (payments), Google (sign-in), Netlify (hosting) and an email delivery provider (confirmation and notification emails). They may only use your data to provide their service to us.',
    'Authorities or other parties where the law requires it, or to protect the rights and safety of our users and VMS.',
    'A successor company, if VMS is ever sold or merged, with the same protection for your data.'],
    p: ['We do not sell your personal information.'] },
  { h: 'How long we keep it', p: [
    'We keep your information while your account is active and for as long as needed to provide VMS, resolve disputes, prevent fraud and meet legal and accounting duties. When you delete your account, we delete or anonymise your personal data, except records we must keep by law, such as transaction records.'] },
  { h: 'Security', p: [
    'We use access controls, encrypted connections and trusted providers to protect your data. No system is perfectly secure, so please use a strong, unique password and never share your sign-in codes.'] },
  { h: 'Your rights', p: ['You can ask us to:'], ul: [
    'Give you a copy of the personal data we hold about you.',
    'Correct information that is wrong or out of date.',
    'Delete your account and personal data. You can do this in Settings, under Delete account.',
    'Stop or limit certain uses of your data, or withdraw consent you gave us, such as location access, which you can also switch off in your device settings.'] },
  { h: 'Children', p: ['VMS is for people aged 18 and over. We do not knowingly collect information from anyone under 18. If you think a child has given us information, contact us and we will delete it.'] },
  { h: 'Where data is processed', p: ['Our providers may process data in countries outside Nigeria. We only use providers that protect personal data to a standard that meets the law.'] },
  { h: 'Changes to this policy', p: ['We may update this policy. If we make an important change, we will tell you in the app or by email. The date at the top shows when it was last updated.'] },
  { h: 'Contact us', p: [`${COMPANY}, ${ADDRESS}. Email: ${CONTACT_EMAIL}`] },
];

const TERMS: Section[] = [
  { h: 'Agreeing to these Terms', p: [
    `These Terms are a contract between you and ${COMPANY} (${REG}), the company behind Virtual Market Space ("VMS"). By creating an account or using VMS, you agree to them and to our Privacy Policy. If you do not agree, please do not use VMS.`] },
  { h: 'Who can use VMS', ul: [
    'You must be 18 or older and able to enter a binding contract.',
    'You must give accurate information and keep your sign-in details safe. You are responsible for activity on your account.',
    'One person may not run several accounts to avoid a suspension or a rule.'] },
  { h: 'Buyers, sellers and riders', p: ['You can join VMS as a buyer, a seller or a rider. Seller and rider accounts may need to pass verification and approval by our team, and we may refuse or remove approval if the rules are not met.'] },
  { h: 'What VMS is', p: [
    'VMS is a platform that connects buyers, sellers and riders. Sellers are responsible for their listings, prices, stock, and the quality and legality of what they sell. Riders are independent and are not our employees. We are not the seller of products listed on VMS.'] },
  { h: 'Orders, wallet and payments', ul: [
    'You can fund your VMS wallet through our payment provider, Paystack, and pay for orders from your wallet.',
    'When you pay for an order, the money is held by VMS and is not released to the seller until delivery is confirmed. Once the order is confirmed, the seller receives the item amount and the delivery fee goes to the rider.',
    'Prices, delivery fees and any other charges are shown before you pay. Delivery fees depend on distance, location and item size or weight, and may be set by VMS for specific areas.',
    'Wallet balances are not bank deposits and do not earn interest. You can withdraw eligible balances as the app allows.'] },
  { h: 'Delivery', p: ['Give a correct delivery address and phone number, and be reachable at delivery. Delivery times are estimates. If a delivery fails because of wrong details or no one being available, extra charges may apply.'] },
  { h: 'Refunds and disputes', p: [
    'If an order does not arrive, is not as described, or is damaged, contact support promptly through the app. We will review the order and may refund the buyer, release payment to the seller, or split it, based on the evidence from both sides. Our decision on a dispute made in good faith is final inside VMS, but it does not take away your legal rights.'] },
  { h: 'Things you must not do', ul: [
    'Sell or promote illegal, stolen, counterfeit, dangerous or prohibited items, including weapons, drugs and anything that breaks Nigerian law.',
    'Post false, misleading, abusive, hateful, sexual or infringing content, or content that exposes other people\'s private information.',
    'Defraud, spam or harass others, take payments or deals off VMS to avoid fees, or manipulate reviews.',
    'Try to hack, scrape, overload or reverse-engineer VMS, or use it to send malware.'] },
  { h: 'Your content', p: [
    'You own the content you post. You give VMS a worldwide, non-exclusive licence to host, show, share and promote it inside VMS and in our marketing so the service can work. You promise you have the right to post it. We may remove content that breaks these Terms or the law.'] },
  { h: 'Suspending or closing accounts', p: ['We may suspend or close an account, hold payouts while we investigate, or remove content if we believe these Terms or the law have been broken, or to protect users. You can close your account at any time in Settings, under Delete account.'] },
  { h: 'Our responsibility', p: [
    'VMS is provided "as is" and "as available". We work hard to keep it running but do not promise it will always be uninterrupted or error free.',
    'To the extent the law allows, we are not liable for what sellers, buyers or riders do or fail to do, or for indirect losses. Nothing in these Terms limits liability that cannot be limited by law.'] },
  { h: 'Governing law', p: ['These Terms are governed by the laws of the Federal Republic of Nigeria. Disputes that cannot be settled by talking to us first will be handled by the courts of Lagos State.'] },
  { h: 'Changes to these Terms', p: ['We may update these Terms. If a change is important, we will tell you in the app or by email. If you keep using VMS after a change, you accept the new Terms.'] },
  { h: 'Contact us', p: [`${COMPANY}, ${ADDRESS}. Email: ${CONTACT_EMAIL}`] },
];

export default function LegalDocPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const isPrivacy = kind === 'privacy';
  const sections = isPrivacy ? PRIVACY : TERMS;
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service';
  const other = isPrivacy ? { to: '/terms', label: 'Terms of Service' } : { to: '/privacy', label: 'Privacy Policy' };

  return (
    <div style={{ minHeight: '100vh', background: '#0b0b0d', color: '#e4e4e7', fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '28px 20px 60px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none' }}>
            <span style={{ width: 42, height: 42, borderRadius: 12, background: '#f5a524', color: '#1a1203', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15 }}>VMS</span>
            <span style={{ color: '#f4f4f5', fontWeight: 700, fontSize: 16 }}>Virtual Market Space</span>
          </Link>
          <Link to="/auth" style={{ color: '#f5a524', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>Back to app</Link>
        </div>

        <div style={{ height: 4, borderRadius: 4, background: 'linear-gradient(90deg,#f5a524,#2dd4bf)', marginBottom: 26 }} />
        <h1 style={{ fontSize: 34, lineHeight: '40px', margin: '0 0 8px', color: '#f4f4f5', letterSpacing: '-0.5px' }}>{title}</h1>
        <p style={{ margin: '0 0 28px', color: '#a1a1aa', fontSize: 14 }}>Effective {EFFECTIVE}. {COMPANY}, {ADDRESS}.</p>

        {sections.map((s, i) => (
          <section key={s.h} style={{ marginBottom: 26 }}>
            <h2 style={{ fontSize: 20, margin: '0 0 10px', color: '#f5a524' }}>{i + 1}. {s.h}</h2>
            {s.p?.map((t, j) => <p key={j} style={{ margin: '0 0 10px', fontSize: 15, lineHeight: '25px', color: '#d4d4d8' }}>{t}</p>)}
            {s.ul && (
              <ul style={{ margin: '0 0 10px', paddingLeft: 22, listStyle: 'disc' }}>
                {s.ul.map((t, j) => <li key={j} style={{ fontSize: 15, lineHeight: '25px', color: '#d4d4d8', marginBottom: 6 }}>{t}</li>)}
              </ul>
            )}
          </section>
        ))}

        <div style={{ borderTop: '1px solid #26262b', paddingTop: 18, marginTop: 34, fontSize: 14, color: '#a1a1aa' }}>
          Also read our <Link to={other.to} style={{ color: '#2dd4bf' }}>{other.label}</Link>.
        </div>
      </div>
    </div>
  );
}
