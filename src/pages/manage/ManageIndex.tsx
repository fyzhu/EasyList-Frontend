import { createEffect } from "solid-js"
import { useRouter } from "~/hooks"
import { me } from "~/store"
import { UserMethods } from "~/types"

const ManageIndex = () => {
  const { to, searchParams } = useRouter()
  createEffect(() => {
    // the current user may be set after this page is first rendered
    if (me().id === undefined) return
    // SSO binding returns to /@manage?sso_id=..., which the profile page handles.
    // Storages is only available to admins.
    const page =
      !searchParams["sso_id"] && UserMethods.is_admin(me())
        ? "storages"
        : "profile"
    to(`/@manage/${page}${location.search}`, false, { replace: true })
  })
  return null
}

export default ManageIndex
