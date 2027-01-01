import {
  Anchor,
  Box,
  Button,
  HStack,
  Image,
  Input,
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
import { createSignal, Match, onCleanup, onMount, Show, Switch } from "solid-js"
import { useT } from "~/hooks"
import { handleResp, notify, r } from "~/utils"
import { DriverItem, PageResp, PResp, Resp, Storage } from "~/types"
import { GetDefaultValue } from "./AddOrEdit"

export interface CloudProvider {
  // Used for the translation keys, the icon and the login API path
  name: "aliyun" | "quark" | "123pan" | "baidu" | "115"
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

type Tab = "qrcode" | "manual" | "password"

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
  const [tab, setTab] = createSignal<Tab>(
    props.provider.name === "baidu" ? "manual" : "qrcode",
  )
  const [status, setStatus] = createSignal<Status>("logged_out")
  const [qr, setQr] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [credential, setCredential] = createSignal("")
  const [username, setUsername] = createSignal("")
  const [password, setPassword] = createSignal("")
  const [secondsLeft, setSecondsLeft] = createSignal(0)

  // Bumping the session invalidates the polling of the previous QR code.
  let session = 0
  let timer: number | undefined
  let countdown: number | undefined
  const stopPolling = () => {
    session++
    clearTimeout(timer)
    clearInterval(countdown)
  }
  onCleanup(stopPolling)

  const reset = (next: Status = "logged_out") => {
    stopPolling()
    setQr("")
    setSecondsLeft(0)
    setStatus(next)
  }

  const availableMountPath = async () => {
    const resp: Awaited<PageResp<Storage>> = await r.get("/admin/storage/list")
    if (resp.code !== 200) {
      notify.error(resp.message)
      return
    }
    const used = new Set(resp.data.content.map((s) => s.mount_path))
    let path = props.provider.mountPath
    for (let i = 2; used.has(path); i++) {
      path = `${props.provider.mountPath} ${i}`
    }
    return path
  }

  const mount = async (credentials: Record<string, string>) => {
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
    if (!mountPath) {
      reset()
      return
    }
    const resp: Awaited<PResp<{ id: number }>> = await r.post(
      "/admin/storage/create",
      {
        ...getDefaults(info.data.common),
        driver,
        mount_path: mountPath,
        addition: JSON.stringify({
          ...getDefaults(info.data.additional),
          ...props.provider.addition,
          ...credentials,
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
            if (!data.credential) {
              notify.error(t("storages.cloud_login.missing_credential"))
              reset()
              return
            }
            mount({ [props.provider.credential]: data.credential })
          } else if (data.status === "expired" || Date.now() > deadline) {
            reset("expired")
            notify.info(t("storages.cloud_login.expired"))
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
    const resp: Awaited<
      PResp<{ token: string; qr: string; expires_in?: number }>
    > = await r.post(`/admin/${props.provider.name}/qrcode`)
    if (current !== session) return
    setLoading(false)
    handleResp(resp, (data) => {
      setQr(data.qr)
      setStatus("waiting")
      const lifetime = data.expires_in ? data.expires_in * 1000 : QR_LIFETIME
      const deadline = Date.now() + lifetime
      if (props.provider.name === "115") {
        setSecondsLeft(Math.ceil(lifetime / 1000))
        countdown = window.setInterval(() => {
          const remaining = Math.max(
            0,
            Math.ceil((deadline - Date.now()) / 1000),
          )
          setSecondsLeft(remaining)
          if (remaining === 0) {
            reset("expired")
            notify.info(t("storages.cloud_login.expired"))
          }
        }, 1000)
      }
      poll(data.token, current, deadline)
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
        : name === "password"
          ? `storages.cloud_login.${props.provider.name}_password_tab`
          : `storages.cloud_login.${props.provider.name}_manual_tab`,
    )

  onMount(() => {
    if (props.provider.name === "123pan" || props.provider.name === "115") {
      void getQRCode()
    }
  })

  return (
    <Modal
      blockScrollOnMount={false}
      closeOnOverlayClick={false}
      opened
      onClose={props.onClose}
      size="xl"
      scrollBehavior={props.provider.name === "123pan" ? "inside" : "outside"}
      centered
    >
      <ModalOverlay />
      <ModalContent mx="$4" rounded="$xl">
        <ModalCloseButton />
        <ModalHeader>
          <Text fontSize="$xl" fontWeight="$bold">
            {t("storages.cloud_login.title")}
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
            {(props.provider.name === "baidu"
              ? (["manual"] as const)
              : props.provider.name === "123pan" ||
                  props.provider.name === "115"
                ? (["qrcode", "password", "manual"] as const)
                : (["qrcode", "manual"] as const)
            ).map((name) => (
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
          <Show when={props.provider.name === "baidu"}>
            <Anchor
              href="https://api.oplist.org/"
              target="_blank"
              rel="noopener noreferrer"
              mb="$3"
            >
              {t("storages.cloud_login.baidu_token_link")}
            </Anchor>
          </Show>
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
                    <Show when={props.provider.name === "115"}>
                      <Text color="$neutral11">
                        {t("storages.cloud_login.115_qrcode_expires", {
                          seconds: secondsLeft(),
                        })}
                      </Text>
                      <Button variant="ghost" onClick={getQRCode}>
                        {t("storages.cloud_login.115_refresh_qrcode")}
                      </Button>
                    </Show>
                  </Match>
                </Switch>
              </VStack>
            </Match>
            <Match when={tab() === "manual"}>
              <VStack
                alignItems="end"
                spacing="$3"
                h={props.provider.name === "123pan" ? undefined : "22rem"}
              >
                <Textarea
                  h={props.provider.name === "123pan" ? "9rem" : "$full"}
                  aria-label={tabLabel("manual")}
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
                  onClick={() =>
                    mount({
                      [props.provider.credential]: credential().trim(),
                    })
                  }
                >
                  {t("storages.cloud_login.save")}
                </Button>
                <Show when={props.provider.name === "123pan"}>
                  <Box
                    as="details"
                    open
                    w="$full"
                    p="$3"
                    rounded="$lg"
                    border="1px solid $neutral6"
                  >
                    <Box as="summary" cursor="pointer" fontWeight="$semibold">
                      {t("storages.cloud_login.123pan_token_help")}
                    </Box>
                    <Box
                      as="ol"
                      pl="$5"
                      mt="$3"
                      color="$neutral11"
                      css={{
                        listStyle: "decimal",
                        "& li:not(:last-child)": { marginBottom: "0.5rem" },
                      }}
                    >
                      <li>{t("storages.cloud_login.123pan_token_step1")}</li>
                      <li>{t("storages.cloud_login.123pan_token_step2")}</li>
                      <li>{t("storages.cloud_login.123pan_token_step3")}</li>
                      <li>{t("storages.cloud_login.123pan_token_step4")}</li>
                    </Box>
                    <Text color="$neutral11" mt="$3">
                      {t("storages.cloud_login.123pan_token_warning")}
                    </Text>
                  </Box>
                </Show>
              </VStack>
            </Match>
            <Match
              when={tab() === "password" && props.provider.name === "123pan"}
            >
              <VStack alignItems="stretch" spacing="$3">
                <Input
                  aria-label={t("storages.cloud_login.123pan_username")}
                  placeholder={t("storages.cloud_login.123pan_username")}
                  autocomplete="username"
                  value={username()}
                  onInput={(e) => setUsername(e.currentTarget.value)}
                />
                <Input
                  type="password"
                  aria-label={t("storages.cloud_login.123pan_password")}
                  placeholder={t("storages.cloud_login.123pan_password")}
                  autocomplete="current-password"
                  value={password()}
                  onInput={(e) => setPassword(e.currentTarget.value)}
                />
                <Button
                  disabled={!username().trim() || !password()}
                  loading={status() === "mounting"}
                  onClick={() =>
                    mount({ username: username().trim(), password: password() })
                  }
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
