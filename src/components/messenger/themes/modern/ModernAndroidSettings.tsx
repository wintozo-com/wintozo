import AndroidSettings, { type AndroidSettingsProps } from "../../../AndroidSettings";

/**
 * Современная новогодняя оболочка Android-настроек.
 * Вся логика живёт в одном общем компоненте, здесь только variant.
 */
export default function ModernAndroidSettings(props: AndroidSettingsProps) {
  return <AndroidSettings {...props} variant="modern" />;
}
