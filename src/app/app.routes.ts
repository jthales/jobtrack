import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Dashboard · JobTrack',
    loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'applications',
    title: 'Candidaturas · JobTrack',
    data: { view: 'table' },
    loadComponent: () =>
      import('./features/applications/applications.page').then((m) => m.ApplicationsPage),
  },
  {
    path: 'pipeline',
    title: 'Pipeline · JobTrack',
    data: { view: 'kanban' },
    loadComponent: () =>
      import('./features/applications/applications.page').then((m) => m.ApplicationsPage),
  },
  {
    path: 'applications/:id',
    title: 'Candidatura · JobTrack',
    loadComponent: () =>
      import('./features/applications/application-detail.page').then(
        (m) => m.ApplicationDetailPage,
      ),
  },
  {
    path: 'contacts',
    title: 'Contatos · JobTrack',
    loadComponent: () => import('./features/contacts/contacts.page').then((m) => m.ContactsPage),
  },
  {
    path: 'contacts/:id',
    title: 'Contato · JobTrack',
    loadComponent: () =>
      import('./features/contacts/contact-detail.page').then((m) => m.ContactDetailPage),
  },
  {
    path: 'follow-ups',
    title: 'Follow-ups · JobTrack',
    loadComponent: () =>
      import('./features/follow-ups/follow-ups.page').then((m) => m.FollowUpsPage),
  },
  {
    path: 'rejections',
    title: 'Recusas e aprendizados · JobTrack',
    loadComponent: () =>
      import('./features/rejections/rejections.page').then((m) => m.RejectionsPage),
  },
  {
    path: 'profile',
    title: 'Meu perfil · JobTrack',
    loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'templates',
    title: 'Modelos de mensagem · JobTrack',
    loadComponent: () => import('./features/templates/templates.page').then((m) => m.TemplatesPage),
  },
  {
    path: 'settings',
    title: 'Dados e configurações · JobTrack',
    loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
  },
  { path: '**', redirectTo: '' },
];
