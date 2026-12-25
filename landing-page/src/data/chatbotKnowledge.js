export const INITIAL_QUICK_REPLIES = [
  'What is Taxora?',
  'Explore features',
  'Is Taxora free?',
  'How secure is Taxora?',
  'Join early access',
];

export const WELCOME_MESSAGE = {
  id: 'welcome',
  sender: 'bot',
  text: "Hello! Welcome to Taxora. I can answer questions about our platform features, security, and free Early Access for CA firms. How can I help you today?",
  quickReplies: INITIAL_QUICK_REPLIES,
};

export const FALLBACK_RESPONSE = {
  id: 'fallback',
  text: "I'm sorry, I don't have that information right now. You can submit your enquiry through our Early Access form, and our team can help you.",
  cta: {
    label: 'Go to Early Access Form',
    targetId: 'contact',
  },
  quickReplies: [
    'What is Taxora?',
    'Explore features',
    'Is Taxora free?',
    'Join early access',
  ],
};

export const KNOWLEDGE_BASE = [
  {
    id: 'greeting',
    category: 'General',
    exactMatches: ['hi', 'hello', 'hey', 'hii', 'good morning', 'good afternoon', 'good evening'],
    phrases: ['hi taxora', 'hello taxora', 'hey there'],
    keywords: ['hi', 'hello', 'hey'],
    specificity: 1,
    answer:
      'Hello! Ask me anything about Taxora—such as our features for CA firms, document security, or how to join free Early Access.',
    quickReplies: INITIAL_QUICK_REPLIES,
  },
  {
    id: 'what_is_taxora',
    category: 'General',
    exactMatches: ['what is taxora', 'about taxora', 'tell me about taxora'],
    phrases: [
      'what is taxora',
      'what does taxora do',
      'explain taxora',
      'about taxora',
      'tell me about taxora',
    ],
    keywords: ['taxora', 'platform', 'overview'],
    specificity: 2,
    answer:
      'Taxora is a multi-tenant document management platform built for Chartered Accountants and CA firms. It helps practices organize client records, request documents, collaborate through a dedicated Client Portal, and manage reviews in one secure place.',
    quickReplies: ['Who can use Taxora?', 'Explore features', 'Is Taxora free?', 'Join early access'],
  },
  {
    id: 'who_can_use',
    category: 'General',
    exactMatches: ['who can use taxora', 'who is taxora for'],
    phrases: [
      'who can use taxora',
      'who is taxora for',
      'who is it for',
      'target audience',
      'for chartered accountants',
      'for ca firms',
    ],
    keywords: ['who', 'audience', 'accountants', 'consultants'],
    specificity: 4,
    answer:
      'Taxora is designed for Chartered Accountants, CA firms, accounting professionals, tax consultants, and their individual or business clients.',
    quickReplies: ['What problem does Taxora solve?', 'Explore features', 'Join early access'],
  },
  {
    id: 'problem_solved',
    category: 'General',
    exactMatches: ['what problem does taxora solve', 'why taxora'],
    phrases: [
      'what problem does taxora solve',
      'why use taxora',
      'why taxora',
      'benefits of taxora',
      'problem it solves',
    ],
    keywords: ['problem', 'solve', 'benefit', 'benefits', 'scattered', 'emails'],
    specificity: 4,
    answer:
      'CA firms often lose time chasing missing files across emails and messaging apps. Taxora centralizes client documents by category and financial year, streamlines document requests and follow-ups, and gives clients a structured portal for submissions and downloads.',
    quickReplies: ['Explore features', 'How secure is Taxora?', 'Join early access'],
  },
  {
    id: 'explore_features',
    category: 'Features',
    exactMatches: ['explore features', 'features', 'what are the features'],
    phrases: [
      'explore features',
      'key features',
      'what features',
      'what can taxora do',
      'platform capabilities',
    ],
    keywords: ['feature', 'features', 'capabilities', 'tools'],
    specificity: 2,
    answer:
      'Taxora includes client management, categorized document storage, structured document requests with reminders, a dedicated Client Portal, submission review & approval workflows, notifications, and firm-scoped activity tracking.',
    quickReplies: [
      'Client Portal',
      'Document requests',
      'Document submission & approval',
      'Activity tracking',
    ],
  },
  {
    id: 'client_management',
    category: 'Features',
    exactMatches: ['client management', 'manage clients'],
    phrases: [
      'client management',
      'manage clients',
      'add clients',
      'client records',
      'client directory',
    ],
    keywords: ['client', 'clients', 'directory', 'onboard'],
    specificity: 4,
    answer:
      'CA Admins can maintain a structured directory of individual and business clients inside their isolated firm workspace, invite clients to the Client Portal, and manage all documents and requests per client.',
    quickReplies: ['Client Portal', 'Document management', 'Join early access'],
  },
  {
    id: 'document_management',
    category: 'Features',
    exactMatches: ['document management', 'manage documents'],
    phrases: [
      'document management',
      'manage documents',
      'organize documents',
      'financial year',
      'document categories',
    ],
    keywords: ['documents', 'document', 'files', 'organize', 'categories'],
    specificity: 3,
    answer:
      'Taxora organizes client files by document category and financial/assessment year. CA Admins can upload, preview, download, and manage records cleanly without digging through email threads.',
    quickReplies: ['Secure document storage', 'Document requests', 'Client Portal'],
  },
  {
    id: 'secure_storage',
    category: 'Security',
    exactMatches: [
      'how are documents stored',
      'secure document storage',
      'where are documents stored',
    ],
    phrases: [
      'how are documents stored',
      'where are documents stored',
      'secure document storage',
      'backblaze',
      'private storage',
      'file storage',
    ],
    keywords: ['stored', 'storage', 'b2', 'bucket', 'upload'],
    specificity: 5,
    answer:
      'Documents are stored in private Google Cloud Storage under firm-isolated prefixes, with file-type signature verification and sanitized filenames. Previews and downloads are served using short-lived signed access links rather than permanent public URLs.',
    quickReplies: [
      'Can clients access other clients documents?',
      'Is document access controlled?',
      'Join early access',
    ],
  },
  {
    id: 'document_requests',
    category: 'Features',
    exactMatches: ['document requests', 'request documents'],
    phrases: [
      'document requests',
      'document request',
      'request documents',
      'request files',
      'automated reminders',
      'reminders',
    ],
    keywords: ['request', 'requests', 'reminder', 'reminders', 'due'],
    specificity: 5,
    answer:
      'CA Admins can create structured document requests for clients with clear instructions and due dates. Clients receive notifications and reminders, and can upload requested files directly against each request.',
    quickReplies: ['Document submission & approval', 'Notifications', 'Client Portal'],
  },
  {
    id: 'client_portal',
    category: 'Features',
    exactMatches: ['client portal', 'can clients access their documents'],
    phrases: [
      'client portal',
      'portal access',
      'can clients login',
      'client login',
      'client access',
      'invite clients',
    ],
    keywords: ['portal', 'client'],
    specificity: 4,
    answer:
      'Yes. CA Admins can invite clients via an activation link to set up their own Client Portal account. Once activated, clients can sign in to view and download their shared documents and submit files for open requests.',
    quickReplies: [
      'Document submission & approval',
      'Can clients access other clients documents?',
      'Join early access',
    ],
  },
  {
    id: 'submission_approval',
    category: 'Features',
    exactMatches: [
      'document submission and approval',
      'document submission & approval',
      'approval workflow',
    ],
    phrases: [
      'submission and approval',
      'document submission',
      'approve or reject',
      'approval workflow',
      'review documents',
      'client submission',
    ],
    keywords: ['submission', 'submissions', 'approve', 'approval', 'reject', 'review'],
    specificity: 5,
    answer:
      'When a client submits a document through the Client Portal, the CA Admin can review it and either approve it or request a revision with feedback—keeping review status clear for both your team and the client.',
    quickReplies: ['Notifications', 'Activity tracking', 'Explore features'],
  },
  {
    id: 'notifications',
    category: 'Features',
    exactMatches: ['notifications', 'email notifications'],
    phrases: [
      'notifications',
      'email notifications',
      'alerts',
      'how are users notified',
    ],
    keywords: ['notification', 'notifications', 'alert', 'alerts', 'email'],
    specificity: 4,
    answer:
      'Taxora keeps CA Admins and clients updated with in-app notifications and email alerts for document requests, reminders, client submissions, and approval or revision updates.',
    quickReplies: ['Activity tracking', 'Document requests', 'Join early access'],
  },
  {
    id: 'activity_tracking',
    category: 'Features',
    exactMatches: ['activity tracking', 'activity logs', 'audit log'],
    phrases: [
      'activity tracking',
      'activity log',
      'activity logs',
      'audit trail',
      'track activity',
    ],
    keywords: ['activity', 'tracking', 'logs', 'audit', 'history'],
    specificity: 5,
    answer:
      'Taxora records firm-scoped activity logs for key actions such as document uploads, document requests, client submissions, approvals, and account events so your practice has clear operational visibility.',
    quickReplies: ['How secure is Taxora?', 'Explore features', 'Join early access'],
  },
  {
    id: 'is_taxora_free',
    category: 'Early Access',
    exactMatches: ['is taxora free', 'pricing', 'cost'],
    phrases: [
      'is taxora free',
      'is it free',
      'how much does it cost',
      'what is the price',
      'pricing plan',
      'pricing plans',
      'any charges',
      'early access free',
    ],
    keywords: ['free', 'cost', 'pricing', 'price', 'charges', 'fee', 'fees', 'paid', 'subscription'],
    specificity: 5,
    answer:
      'Yes! Taxora is currently completely free for early-access CA firms. There are no subscription charges or payment requirements during Early Access—firms can use the platform in real-world workflows and share feedback.',
    cta: {
      label: 'Request Free Early Access',
      targetId: 'contact',
    },
    quickReplies: ['Join early access', 'How does onboarding work?', 'Explore features'],
  },
  {
    id: 'how_to_join',
    category: 'Early Access',
    exactMatches: ['join early access', 'how to join', 'how can a ca firm join'],
    phrases: [
      'join early access',
      'how can a ca firm join',
      'how to join',
      'how to sign up',
      'get early access',
      'request early access',
      'apply for early access',
      'register my firm',
    ],
    keywords: ['join', 'apply', 'register', 'signup', 'enquire', 'enquiry'],
    specificity: 5,
    answer:
      'Taxora Early Access is currently free for CA firms. You can submit your firm details through the Early Access enquiry form on this website, and our team will review and onboard your workspace.',
    cta: {
      label: 'Go to Early Access Form',
      targetId: 'contact',
    },
    quickReplies: ['How does onboarding work?', 'Is Taxora free?', 'Request a demo'],
  },
  {
    id: 'onboarding',
    category: 'Early Access',
    exactMatches: ['how does onboarding work', 'onboarding'],
    phrases: [
      'how does onboarding work',
      'onboarding process',
      'how do we get started',
      'how to get started',
      'activation link',
    ],
    keywords: ['onboarding', 'onboard', 'started', 'setup', 'activate'],
    specificity: 5,
    answer:
      'After you submit the Early Access enquiry form and your CA firm is approved and created, your firm’s initial CA Admin receives a single-use activation link by email to set a password and sign in to your dedicated workspace.',
    cta: {
      label: 'Go to Early Access Form',
      targetId: 'contact',
    },
    quickReplies: ['Is Taxora free?', 'Explore features', 'How secure is Taxora?'],
  },
  {
    id: 'demo_request',
    category: 'Early Access',
    exactMatches: ['request a demo', 'can i request a product demonstration'],
    phrases: [
      'product demonstration',
      'request a demo',
      'book a demo',
      'schedule a demo',
      'live demo',
    ],
    keywords: ['demo', 'demonstration', 'walkthrough'],
    specificity: 5,
    answer:
      'Yes—you can request a product walkthrough or Early Access onboarding by submitting your firm details in our Early Access enquiry form below, and our team will follow up with you.',
    cta: {
      label: 'Request via Early Access Form',
      targetId: 'contact',
    },
    quickReplies: ['How does onboarding work?', 'Explore features', 'Is Taxora free?'],
  },
  {
    id: 'client_isolation',
    category: 'Security',
    exactMatches: [
      'can clients access other clients documents',
      'can clients see other clients',
    ],
    phrases: [
      'other clients documents',
      'other firms',
      'data isolation',
      'tenant isolation',
      'multi tenant isolation',
      'firm isolation',
    ],
    keywords: ['isolation', 'isolated', 'separate', 'privacy', 'cross'],
    specificity: 6,
    answer:
      'No. Taxora enforces strict firm-level and client-level isolation. Every query and file access is scoped to the authenticated user’s firm, and Client Portal users can only access documents and requests assigned to their own client profile.',
    quickReplies: [
      'How are documents stored?',
      'Is document access controlled?',
      'Join early access',
    ],
  },
  {
    id: 'access_control',
    category: 'Security',
    exactMatches: ['how secure is taxora', 'is document access controlled', 'security'],
    phrases: [
      'how secure is taxora',
      'is document access controlled',
      'access controlled',
      'access control',
      'signed url',
      'signed links',
      'authentication',
    ],
    keywords: ['secure', 'security', 'safe', 'controlled', 'auth', 'csrf', 'protected'],
    specificity: 3,
    answer:
      'Yes. Taxora uses HTTP-only cookie authentication, CSRF protection on state-changing requests, role-based authorization (CA Admin vs. Client), strict firm isolation, private Google Cloud Storage, and short-lived signed URLs for document previews and downloads.',
    quickReplies: [
      'How are documents stored?',
      'Can clients access other clients documents?',
      'Join early access',
    ],
  },
];

export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchChatbotQuery(rawInput) {
  const normalized = normalizeText(rawInput);
  if (!normalized) {
    return null;
  }

  const inputTokens = normalized.split(' ').filter(Boolean);
  let bestEntry = null;
  let bestScore = 0;

  for (const entry of KNOWLEDGE_BASE) {
    let score = 0;

    if (entry.exactMatches?.some((m) => normalizeText(m) === normalized)) {
      score += 100;
    }

    if (entry.phrases) {
      for (const phrase of entry.phrases) {
        const normPhrase = normalizeText(phrase);
        if (!normPhrase) continue;
        if (normalized.includes(normPhrase)) {
          const wordCount = normPhrase.split(' ').length;
          score += 20 + wordCount * 8;
        }
      }
    }

    if (entry.keywords) {
      for (const keyword of entry.keywords) {
        const normKw = normalizeText(keyword);
        if (normKw && inputTokens.includes(normKw)) {
          score += 8;
        }
      }
    }

    if (score > 0) {
      score += entry.specificity || 0;
      if (score > bestScore) {
        bestScore = score;
        bestEntry = entry;
      }
    }
  }

  if (!bestEntry || bestScore < 8) {
    return {
      matched: false,
      id: FALLBACK_RESPONSE.id,
      text: FALLBACK_RESPONSE.text,
      cta: FALLBACK_RESPONSE.cta,
      quickReplies: FALLBACK_RESPONSE.quickReplies,
    };
  }

  return {
    matched: true,
    id: bestEntry.id,
    category: bestEntry.category,
    text: bestEntry.answer,
    cta: bestEntry.cta || null,
    quickReplies: bestEntry.quickReplies || INITIAL_QUICK_REPLIES,
  };
}
