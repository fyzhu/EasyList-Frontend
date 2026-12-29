import {
  Box,
  Button,
  HStack,
  Image,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  Textarea,
  VStack,
} from "@hope-ui/solid"
import { createSignal, Match, onCleanup, Switch } from "solid-js"
import { useT } from "~/hooks"
import { handleResp, notify, r } from "~/utils"
import { DriverItem, PageResp, PResp, Resp, Storage } from "~/types"
import { GetDefaultValue } from "./AddOrEdit"

export interface CloudProvider {
  // Used for the translation keys, the icon and the login API path
  name: "aliyun" | "quark"
  icon: string
  driver: string
  mountPath: string
  // Addition field that receives the credential
  credential: string
  placeholder: string
  // Overrides for the driver's default addition values
  addition?: Record<string, string>
}

const POLL_INTERVAL = 2000
const QR_LIFETIME = 5 * 60 * 1000

type Tab = "qrcode" | "manual"

type Status = "logged_out" | "waiting" | "mounting" | "mounted" | "expired"

interface QRStatus {
  status: "waiting" | "expired" | "success"
  credential?: string
}

const getDefaults = (items: DriverItem[]) =>
  Object.fromEntries(
    items.map((item) => [item.name, GetDefaultValue(item.type, item.default)]),
  )

export const CloudLoginModal = (props: {
  provider: CloudProvider
  onClose: () => void
  onMounted: () => void
}) => {
  const t = useT()
  const [tab, setTab] = createSignal<Tab>("qrcode")
  const [status, setStatus] = createSignal<Status>("logged_out")
  const [qr, setQr] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [credential, setCredential] = createSignal("")

  // Bumping the session invalidates the polling of the previous QR code.
  let session = 0
  let timer: number | undefined
  const stopPolling = () => {
    session++
    clearTimeout(timer)
  }
  onCleanup(stopPolling)

  const reset = (next: Status = "logged_out") => {
    stopPolling()
    setQr("")
    setStatus(next)
  }

  const availableMountPath = async () => {
    const resp: Awaited<PageResp<Storage>> = await r.get("/admin/storage/list")
    const used = new Set(
      resp.code === 200 ? resp.data.content.map((s) => s.mount_path) : [],
    )
    let path = props.provider.mountPath
    for (let i = 2; used.has(path); i++) {
      path = `${props.provider.mountPath} ${i}`
    }
    return path
  }

  const mount = async (value: string) => {
    setStatus("mounting")
    const { driver } = props.provider
    const info: Resp<{ common: DriverItem[]; additional: DriverItem[] }> =
      await r.get(`/admin/driver/info?driver=${driver}`)
    if (info.code !== 200) {
      notify.error(info.message)
      reset()
      return
    }
    const mountPath = await availableMountPath()
    const resp: Awaited<PResp<{ id: number }>> = await r.post(
      "/admin/storage/create",
      {
        ...getDefaults(info.data.common),
        driver,
        mount_path: mountPath,
        addition: JSON.stringify({
          ...getDefaults(info.data.additional),
          ...props.provider.addition,
          [props.provider.credential]: value,
        }),
      },
    )
    if (resp.code !== 200) {
      // The backend keeps a storage that failed to initialize, so remove it.
      if (resp.data?.id) {
        await r.post(`/admin/storage/delete?id=${resp.data.id}`)
      }
      notify.error(resp.message)
      reset()
      return
    }
    reset("mounted")
    notify.success(t("storages.cloud_login.success", { path: mountPath }))
    props.onMounted()
    props.onClose()
  }

  const poll = (token: string, current: number, deadline: number) => {
    timer = window.setTimeout(async () => {
      const resp: Awaited<PResp<QRStatus>> = await r.get(
        `/admin/${props.provider.name}/qrcode_status`,
        { params: { token } },
      )
      if (current !== session) return
      handleResp(
        resp,
        (data) => {
          if (data.status === "success") {
            setQr("")
            mount(data.credential!)
          } else if (data.status === "expired" || Date.now() > deadline) {
            reset("expired")
          } else {
            poll(token, current, deadline)
          }
        },
        () => reset(),
      )
    }, POLL_INTERVAL)
  }

  const getQRCode = async () => {
    reset()
    const current = session
    setLoading(true)
    const resp: Awaited<PResp<{ token: string; qr: string }>> = await r.post(
      `/admin/${props.provider.name}/qrcode`,
    )
    if (current !== session) return
    setLoading(false)
    handleResp(resp, (data) => {
      setQr(data.qr)
      setStatus("waiting")
      poll(data.token, current, Date.now() + QR_LIFETIME)
    })
  }

  const switchTab = (next: Tab) => {
    if (next === tab() || status() === "mounting") return
    reset()
    setLoading(false)
    setTab(next)
  }

  const tabLabel = (name: Tab) =>
    t(
      name === "qrcode"
        ? "storages.cloud_login.qrcode_tab"
        : `storages.cloud_login.${props.provider.name}_manual_tab`,
    )

  return (
    <Modal
      blockScrollOnMount={false}
      closeOnOverlayClick={false}
      opened
      onClose={props.onClose}
      size="xl"
      centered
    >
      <ModalOverlay />
      <ModalContent mx="$4" rounded="$xl">
        <ModalCloseButton />
        <ModalHeader>
          <Text fontSize="$xl" fontWeight="$bold">
            {t("storages.cloud_login.title")}
          </Text>
          <Text fontSize="$sm" fontWeight="$normal" color="$neutral11">
            {t("storages.cloud_login.status")}
            {t(`storages.cloud_login.${status()}`)}
          </Text>
        </ModalHeader>
        <ModalBody>
          <HStack
            spacing="$1"
            p="$1"
            mb="$3"
            border="1px solid $neutral6"
            rounded="$lg"
          >
            {(["qrcode", "manual"] as const).map((name) => (
              <Button
                flex="1"
                variant={tab() === name ? "subtle" : "ghost"}
                colorScheme={tab() === name ? "info" : "neutral"}
                aria-pressed={tab() === name}
                onClick={() => switchTab(name)}
              >
                {tabLabel(name)}
              </Button>
            ))}
          </HStack>
          <Text color="$neutral11" mb="$3">
            {t(`storages.cloud_login.${props.provider.name}_${tab()}_tips`)}
          </Text>
          <Switch>
            <Match when={tab() === "qrcode"}>
              <VStack
                justifyContent="center"
                spacing="$3"
                h="22rem"
                border="1px dashed $neutral7"
                rounded="$xl"
              >
                <Switch
                  fallback={
                    <Button
                      loading={loading() || status() === "mounting"}
                      onClick={getQRCode}
                      color="white"
                      css={{
                        background: "linear-gradient(90deg, #1cd0e0, #2563ff)",
                      }}
                    >
                      {t("storages.cloud_login.get_qrcode")}
                    </Button>
                  }
                >
                  <Match when={qr()}>
                    <Box bgColor="white" p="$2" rounded="$lg">
                      <Image src={qr()} alt="QR code" boxSize="16rem" />
                    </Box>
                  </Match>
                </Switch>
              </VStack>
            </Match>
            <Match when={tab() === "manual"}>
              <VStack alignItems="end" spacing="$3" h="22rem">
                <Textarea
                  h="$full"
                  value={credential()}
                  placeholder={props.provider.placeholder}
                  onInput={(e: InputEvent) =>
                    setCredential(
                      (e.currentTarget as HTMLTextAreaElement).value,
                    )
                  }
                />
                <Button
                  disabled={!credential().trim()}
                  loading={status() === "mounting"}
                  onClick={() => mount(credential().trim())}
                >
                  {t("storages.cloud_login.save")}
                </Button>
              </VStack>
            </Match>
          </Switch>
        </ModalBody>
        <ModalFooter>
          <Button
            variant="outline"
            colorScheme="neutral"
            onClick={props.onClose}
          >
            {t("global.close")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
