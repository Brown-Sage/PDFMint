import { Slider as HeroSlider } from "@heroui/react/slider";

interface SliderProps {
  className?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled: boolean;
  "aria-label": string;
  onValueChange: (value: number) => void;
}

export function Slider({ min, max, step, value, disabled, onValueChange, ...props }: SliderProps) {
  return (
    <HeroSlider {...props} minValue={min} maxValue={max} step={step} value={value}
      isDisabled={disabled} onChange={(next) => onValueChange(Array.isArray(next) ? next[0] : next)}>
      <HeroSlider.Track>
        <HeroSlider.Fill />
        <HeroSlider.Thumb />
      </HeroSlider.Track>
    </HeroSlider>
  );
}
