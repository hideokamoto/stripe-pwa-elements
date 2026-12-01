import i18next from 'i18next';
import I18nextBrowserLanguageDetector from 'i18next-browser-languagedetector';

const portuguese = {
  'Pay': 'Pagar',
  'Failed to load Stripe': 'Falha ao ler Stripe',
  'Add your payment information': 'Informações do seu Pagamento',
  'Add card': 'Adicionar Cartão',
  'Add a card': 'Adicionar um Cartão',
  'Add': 'Adicionar',
  'Card information': 'Informações do Cartão',
  'Card Number': 'Número do Cartão',
  'MM / YY': 'MM / AA',
  'CVC': 'Número de Segurança(CVC)',
  'Postal Code': 'Cep',
  'Close': 'Fechar',
  'Loading': 'Carregando',
  'Payment information': 'Informações de pagamento',
  'Billing address': 'Endereço de cobrança',
  'Shipping address': 'Endereço de entrega',
  'Save': 'Salvar',
  'Please complete your billing address.': 'Preencha seu endereço de cobrança.',
  'Please complete your shipping address.': 'Preencha seu endereço de entrega.',
  'Please enter your email address.': 'Informe seu endereço de e-mail.',
  'Please enter a valid email address.': 'Informe um endereço de e-mail válido.',
};

i18next.use(I18nextBrowserLanguageDetector).init({
  fallbackLng: {
    pt: ['pt-BR', 'en'],
    default: ['en'],
  },
  nonExplicitSupportedLngs: true,
  debug: false,
  resources: {
    'en': {
      translation: {},
    },
    'ja': {
      translation: {
        'Pay': '支払う',
        'Failed to load Stripe': 'ライブラリの読み込みに失敗しました。',
        'Add your payment information': '支払情報を追加',
        'Add card': 'カードを追加',
        'Add a card': 'カードを追加',
        'Add': '追加',
        'Card information': 'カード情報',
        'Card Number': 'カード番号',
        'MM / YY': '月 / 年',
        'CVC': 'セキュリティコード(CVC)',
        'Postal Code': '郵便番号',
        'Close': '閉じる',
        'Loading': '読み込み中',
        'Payment information': '支払情報',
        'Billing address': '請求先住所',
        'Shipping address': '配送先住所',
        'Save': '保存',
        'Please complete your billing address.': '請求先住所を入力してください。',
        'Please complete your shipping address.': '配送先住所を入力してください。',
        'Please enter your email address.': 'メールアドレスを入力してください。',
        'Please enter a valid email address.': '有効なメールアドレスを入力してください。',
      },
    },
    'pt-BR': {
      translation: portuguese,
    },
    'pt': {
      translation: portuguese,
    },
  },
});

export const i18n = i18next;
