import {
  Button,
  Grid,
  Image,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  VStack,
} from "@hope-ui/solid"
import { createSignal, For, Show } from "solid-js"
import { BsThreeDots } from "solid-icons/bs"
import { useRouter, useT } from "~/hooks"
import { CloudLoginModal, CloudProvider } from "./CloudLoginModal"

const providers: CloudProvider[] = [
  {
    name: "aliyun",
    icon: "aliyundrive.png",
    driver: "AliyundriveOpen",
    mountPath: "/Aliyun",
    credential: "refresh_token",
    placeholder: "refresh_token",
    addition: { drive_type: "backup" },
  },
  {
    name: "quark",
    icon: "quark.png",
    driver: "Quark",
    mountPath: "/Quark",
    credential: "cookie",
    placeholder: "__pus=...; __puus=...",
  },
  {
    name: "123pan",
    icon: "123pan.ico",
    driver: "123Pan",
    mountPath: "/123Pan",
    credential: "AccessToken",
    placeholder: "Token",
  },
  {
    name: "baidu",
    icon: "baidu.ico",
    driver: "BaiduNetdisk",
    mountPath: "/Baidu",
    credential: "refresh_token",
    placeholder: "refresh_token",
  },
  {
    name: "115",
    icon: "115.ico",
    driver: "115 Cloud",
    mountPath: "/115",
    credential: "cookie",
    placeholder: "UID=...; CID=...; SEID=...",
  },
]

export const AddStorageModal = (props: {
  opened: boolean
  onClose: () => void
  onMounted: () => void
}) => {
  const t = useT()
  const { to } = useRouter()
  const [selected, setSelected] = createSignal<CloudProvider>()
  const [login, setLogin] = createSignal<CloudProvider>()
  const close = () => {
    setSelected()
    props.onClose()
  }
  return (
    <>
      <Show when={login()} keyed>
        {(provider) => (
          <CloudLoginModal
            provider={provider}
            onClose={() => setLogin()}
            onMounted={props.onMounted}
          />
        )}
      </Show>
      <Modal
        blockScrollOnMount={false}
        opened={props.opened}
        onClose={close}
        size="3xl"
        centered
      >
        <ModalOverlay />
        <ModalContent mx="$4" rounded="$xl">
          <ModalCloseButton />
          <ModalHeader fontSize="$xl" fontWeight="$bold">
            {t("storages.add_modal.title")}
          </ModalHeader>
          <ModalBody minH="22rem">
            <Text color="$neutral11" mb="$4">
              {t("storages.add_modal.description")}
            </Text>
            <Text fontWeight="$semibold" mb="$2">
              {t("storages.add_modal.third_party")}
            </Text>
            <Grid
              gap="$4"
              templateColumns={{
                "@initial": "repeat(2, 1fr)",
                "@sm": "repeat(3, 1fr)",
              }}
            >
              <For each={providers}>
                {(provider) => (
                  <VStack
                    as="button"
                    type="button"
                    aria-pressed={selected() === provider}
                    spacing="$2"
                    justifyContent="center"
                    h="$32"
                    rounded="$lg"
                    border="1px solid"
                    borderColor={
                      selected() === provider ? "$info9" : "$neutral6"
                    }
                    bgColor={selected() === provider ? "$info3" : "$neutral2"}
                    color="$neutral12"
                    cursor="pointer"
                    _hover={{ borderColor: "$info8" }}
                    onClick={() => setSelected(provider)}
                  >
                    <Image
                      src={`${window.__dynamic_base__}/images/${provider.icon}`}
                      alt=""
                      boxSize="$10"
                      rounded="$lg"
                      css={
                        provider.name === "123pan"
                          ? {
                              // Fill the transparent lettering without affecting the rounded corners.
                              background:
                                "linear-gradient(white, white) center / 90% 50% no-repeat",
                            }
                          : undefined
                      }
                    />
                    <Text>{t(`storages.add_modal.${provider.name}`)}</Text>
                  </VStack>
                )}
              </For>
              <VStack
                as="button"
                type="button"
                spacing="$2"
                justifyContent="center"
                h="$32"
                rounded="$lg"
                border="1px solid"
                borderColor="$neutral6"
                bgColor="$neutral2"
                color="$neutral12"
                cursor="pointer"
                _hover={{ borderColor: "$info8" }}
                onClick={() => {
                  close()
                  to("/@manage/storages/add")
                }}
              >
                <BsThreeDots size={40} />
                <Text>{t("storages.add_modal.more")}</Text>
              </VStack>
            </Grid>
          </ModalBody>
          <ModalFooter display="flex" gap="$4">
            <Button variant="outline" colorScheme="neutral" onClick={close}>
              {t("global.cancel")}
            </Button>
            <Button
              disabled={!selected()}
              onClick={() => {
                setLogin(selected())
                close()
              }}
            >
              {t("global.ok")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  )
}
