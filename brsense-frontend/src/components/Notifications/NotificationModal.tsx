import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
} from "@chakra-ui/react";
import { COLORS } from "../../colors/colors";
import { NotificationSettingsCard } from "./NotificationSettingsCard";

interface NotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NotificationModal({ isOpen, onClose }: NotificationModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" isCentered>
      <ModalOverlay backdropFilter="blur(6px)" bg="blackAlpha.700" />
      <ModalContent
        bg={COLORS.background}
        borderColor="#232D3F"
        borderWidth="1px"
        borderRadius="2xl"
        boxShadow="2xl"
        mx={4}
      >
        <ModalHeader
          color="white"
          borderBottom="1px solid"
          borderColor="#232D3F"
          px={5}
          py={4}
          fontSize="lg"
        >
          Meus Alertas
        </ModalHeader>
        <ModalCloseButton color="gray.400" top={3.5} right={4} _hover={{ color: "white" }} />
        <ModalBody p={5}>
          <NotificationSettingsCard />
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
