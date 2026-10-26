import { Redirect } from 'expo-router'

export default function FoundationRedirect() {
  return <Redirect href={{ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: 'cantonese-foundation-tone-intro' } }} />
}