/**
 * Bodies of the built-in templates as shipped up to schema v3 (frozen).
 * The v3 → v4 migration uses them to recognise templates the user never edited.
 */
export const V3_DEFAULT_TEMPLATE_BODIES: Readonly<Record<string, string>> = {
  'default-linkedin_connection-pt':
    'Olá, {{recruiterName}}! Me candidatei à vaga de {{jobTitle}} na {{companyName}} e gostaria de me conectar para acompanhar oportunidades. Obrigado!',
  'default-linkedin_connection-en':
    'Hi {{recruiterName}}! I recently applied for the {{jobTitle}} role at {{companyName}} and would love to connect. Thanks!',
  'default-first_message-pt':
    'Olá, {{recruiterName}}, tudo bem?\n\nMeu nome é {{candidateName}} e me candidatei recentemente à vaga de {{jobTitle}} na {{companyName}}. Tenho bastante interesse na posição e acredito que minha experiência pode contribuir com o time.\n\nFico à disposição para conversarmos. Obrigado pela atenção!',
  'default-first_message-en':
    "Hi {{recruiterName}}, I hope you're doing well!\n\nMy name is {{candidateName}} and I recently applied for the {{jobTitle}} position at {{companyName}}. I'm very interested in the role and believe my experience would be a great fit for the team.\n\nI'd be happy to chat whenever it's convenient for you. Thank you!",
  'default-resume_submission-pt':
    'Olá, {{recruiterName}}!\n\nConforme conversamos, segue meu currículo para a vaga de {{jobTitle}} na {{companyName}}. Fico à disposição para qualquer informação adicional.\n\nAtenciosamente,\n{{candidateName}}',
  'default-resume_submission-en':
    'Hi {{recruiterName}},\n\nAs discussed, please find attached my resume for the {{jobTitle}} position at {{companyName}}. Let me know if you need any additional information.\n\nBest regards,\n{{candidateName}}',
  'default-follow_up_application-pt':
    'Olá, {{recruiterName}}! Me candidatei à vaga de {{jobTitle}} na {{companyName}} em {{applicationDate}} e gostaria de saber se há alguma atualização sobre o processo. Continuo muito interessado(a) na oportunidade. Obrigado!',
  'default-follow_up_application-en':
    'Hi {{recruiterName}}! I recently applied for the {{jobTitle}} position at {{companyName}} and wanted to follow up on my application. I remain very interested in the opportunity. Thank you!',
  'default-follow_up_interview-pt':
    'Olá, {{recruiterName}}! Espero que esteja tudo bem. Gostaria de saber se há novidades sobre o processo para {{jobTitle}} na {{companyName}} após nossa entrevista. Sigo à disposição para os próximos passos.',
  'default-follow_up_interview-en':
    "Hi {{recruiterName}}! I hope you're well. I wanted to check in on the next steps for the {{jobTitle}} position at {{companyName}} after our interview. I'm still very excited about the opportunity.",
  'default-thanks_connection-pt':
    'Olá, {{recruiterName}}! Obrigado por aceitar minha conexão. Tenho acompanhado a {{companyName}} e adoraria conversar sobre a vaga de {{jobTitle}} quando for possível.',
  'default-thanks_connection-en':
    "Hi {{recruiterName}}! Thanks for connecting. I've been following {{companyName}} and would love to chat about the {{jobTitle}} opening whenever you have a moment.",
  'default-thanks_interview-pt':
    'Olá, {{recruiterName}}! Muito obrigado pela conversa de hoje sobre a vaga de {{jobTitle}}. Gostei bastante de conhecer mais sobre a {{companyName}} e fiquei ainda mais animado(a) com a oportunidade.\n\nAbraço,\n{{candidateName}}',
  'default-thanks_interview-en':
    'Hi {{recruiterName}}, thank you for taking the time to speak with me today about the {{jobTitle}} role. I really enjoyed learning more about {{companyName}} and I am even more excited about the opportunity.\n\nBest,\n{{candidateName}}',
  'default-status_inquiry-pt':
    'Olá, {{recruiterName}}! Tudo bem? Me candidatei à vaga de {{jobTitle}} na {{companyName}} e gostaria de saber em que etapa está o processo. Se meu perfil não seguir adiante, um feedback sobre o motivo me ajudaria muito a evoluir. Agradeço desde já!\n\n{{candidateName}}',
  'default-status_inquiry-en':
    'Hi {{recruiterName}}! I applied for the {{jobTitle}} position at {{companyName}} and would love to know which stage the process is in. If my profile does not move forward, any feedback on the reason would really help me improve. Thanks in advance!\n\n{{candidateName}}',
};
