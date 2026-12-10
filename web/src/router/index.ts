import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { i18n } from '@/i18n'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/cadastro',
      name: 'register',
      component: () => import('@/views/RegisterView.vue'),
      meta: { guestOnly: true, titleKey: 'auth.registerTitle' },
    },
    {
      path: '/',
      component: () => import('@/layouts/AppLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('@/views/HomeView.vue'),
          meta: { titleKey: 'nav.home' },
        },
        {
          path: 'telegram',
          name: 'telegram',
          component: () => import('@/views/TelegramView.vue'),
          meta: { titleKey: 'telegram.title' },
        },
        {
          path: 'users',
          name: 'users',
          component: () => import('@/views/UsersView.vue'),
          meta: { titleKey: 'users.title', requiresAdmin: true },
        },
        {
          path: 'perfil',
          name: 'profile',
          component: () => import('@/views/ProfileView.vue'),
          meta: { titleKey: 'account.profileTitle' },
        },
        {
          path: 'sessoes',
          name: 'sessions',
          component: () => import('@/views/SessionsView.vue'),
          meta: { titleKey: 'account.sessionsTitle' },
        },
        {
          path: 'senha',
          name: 'password',
          component: () => import('@/views/PasswordView.vue'),
          meta: { titleKey: 'account.passwordTitle' },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  const { restore, user } = useAuth()
  const signedIn = await restore()
  if (to.meta.requiresAuth && !signedIn) {
    return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }
  }
  if (to.meta.guestOnly && signedIn) return { name: 'home' }
  if (to.meta.requiresAdmin && user.value?.role !== 'admin') return { name: 'home' }
  if (to.name === 'password' && user.value && !user.value.hasPassword) return { name: 'home' }
})

export function applyDocumentTitle(to: RouteLocationNormalized) {
  const title = to.meta.titleKey ? i18n.global.t(to.meta.titleKey) : ''
  document.title = title ? `${title} · PromoHook` : 'PromoHook'
}

router.afterEach((to) => {
  applyDocumentTitle(to)
})

export default router
