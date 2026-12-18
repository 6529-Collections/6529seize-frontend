import { renderHook, act } from '@testing-library/react';
import useLongPressInteraction from '@/hooks/useLongPressInteraction';

jest.useFakeTimers();

describe('useLongPressInteraction', () => {
  afterEach(() => {
    jest.clearAllTimers();
  });

  it('initializes with correct default values', () => {
    const { result } = renderHook(() => useLongPressInteraction());
    
    expect(result.current.isActive).toBe(false);
    expect(result.current.longPressTriggered).toBe(false);
    expect(result.current.touchHandlers).toBeDefined();
  });

  it('does not trigger on touch when hasTouchScreen is false', () => {
    const onInteractionStart = jest.fn();
    const { result } = renderHook(() => 
      useLongPressInteraction({ hasTouchScreen: false, onInteractionStart })
    );
    
    const mockTouchEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    act(() => {
      result.current.touchHandlers.onTouchStart(mockTouchEvent);
    });
    
    act(() => {
      jest.advanceTimersByTime(600);
    });
    
    expect(onInteractionStart).not.toHaveBeenCalled();
  });

  it('triggers long press after duration when hasTouchScreen is true', () => {
    const onInteractionStart = jest.fn();
    const { result } = renderHook(() => 
      useLongPressInteraction({ 
        hasTouchScreen: true, 
        onInteractionStart,
        longPressDuration: 500
      })
    );
    
    const mockTouchEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    act(() => {
      result.current.touchHandlers.onTouchStart(mockTouchEvent);
    });
    
    act(() => {
      jest.advanceTimersByTime(500);
    });
    
    expect(onInteractionStart).toHaveBeenCalled();
    expect(result.current.isActive).toBe(true);
    expect(result.current.longPressTriggered).toBe(true);
  });

  it('cancels long press on touch move beyond threshold', () => {
    const onInteractionStart = jest.fn();
    const { result } = renderHook(() => 
      useLongPressInteraction({ 
        hasTouchScreen: true, 
        onInteractionStart,
        moveThreshold: 10
      })
    );
    
    const startEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    const moveEvent = {
      touches: [{ clientX: 120, clientY: 100 }], // moved 20px, beyond threshold
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    act(() => {
      result.current.touchHandlers.onTouchStart(startEvent);
    });
    
    act(() => {
      result.current.touchHandlers.onTouchMove(moveEvent);
    });
    
    act(() => {
      jest.advanceTimersByTime(600);
    });
    
    expect(onInteractionStart).not.toHaveBeenCalled();
  });

  it('does not cancel long press on small movement', () => {
    const onInteractionStart = jest.fn();
    const { result } = renderHook(() => 
      useLongPressInteraction({ 
        hasTouchScreen: true, 
        onInteractionStart,
        moveThreshold: 10
      })
    );
    
    const startEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    const moveEvent = {
      touches: [{ clientX: 105, clientY: 103 }], // moved 5px, within threshold
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    act(() => {
      result.current.touchHandlers.onTouchStart(startEvent);
    });
    
    act(() => {
      result.current.touchHandlers.onTouchMove(moveEvent);
    });
    
    act(() => {
      jest.advanceTimersByTime(600);
    });
    
    expect(onInteractionStart).toHaveBeenCalled();
  });

  it('clears timeout and resets state on touch end', () => {
    const onInteractionStart = jest.fn();
    const { result } = renderHook(() => 
      useLongPressInteraction({ 
        hasTouchScreen: true, 
        onInteractionStart
      })
    );
    
    const mockTouchEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      preventDefault: jest.fn()
    } as React.TouchEvent;
    
    act(() => {
      result.current.touchHandlers.onTouchStart(mockTouchEvent);
    });
    
    act(() => {
      result.current.touchHandlers.onTouchEnd();
    });
    
    act(() => {
      jest.advanceTimersByTime(600);
    });
    
    expect(onInteractionStart).not.toHaveBeenCalled();
    expect(result.current.longPressTriggered).toBe(false);
  });

  const oneFinger = { touches: [{ clientX: 10, clientY: 10 }] } as React.TouchEvent;
  const twoFingers = {
    touches: [{ clientX: 10, clientY: 10 }, { clientX: 12, clientY: 10 }],
  } as React.TouchEvent;

  it.each(["onTouchEnd", "onTouchCancel"] as const)(
    "does not activate after a second finger and %s",
    (finish) => {
      const onInteractionStart = jest.fn();
      const { result } = renderHook(() =>
        useLongPressInteraction({ hasTouchScreen: true, onInteractionStart })
      );
      act(() => {
        result.current.touchHandlers.onTouchStart(oneFinger);
        jest.advanceTimersByTime(200);
        result.current.touchHandlers.onTouchStart(twoFingers);
        result.current.touchHandlers[finish]();
        jest.advanceTimersByTime(600);
      });
      expect(onInteractionStart).not.toHaveBeenCalled();
      expect(result.current.isActive).toBe(false);
    }
  );

  it.each(["onTouchStart", "onTouchMove"] as const)(
    "stops a pending hold when %s reports multiple touches",
    (handler) => {
      const { result } = renderHook(() =>
        useLongPressInteraction({ hasTouchScreen: true })
      );
      act(() => {
        result.current.touchHandlers.onTouchStart(oneFinger);
        result.current.touchHandlers[handler](twoFingers);
        jest.advanceTimersByTime(600);
      });
      expect(result.current.isActive).toBe(false);
    }
  );

  it("cancels when a second finger lands on a different element", () => {
    const { result } = renderHook(() =>
      useLongPressInteraction({ hasTouchScreen: true })
    );
    act(() => {
      result.current.touchHandlers.onTouchStart(oneFinger);
      document.body.dispatchEvent(new Event("touchstart"));
      jest.advanceTimersByTime(600);
    });
    expect(result.current.isActive).toBe(false);
  });

  it("restarts the timer on a fresh press and clears it on disable or unmount", () => {
    const onInteractionStart = jest.fn();
    const { result, rerender, unmount } = renderHook(
      (hasTouchScreen) => useLongPressInteraction({ hasTouchScreen, onInteractionStart }),
      { initialProps: true }
    );
    act(() => {
      result.current.touchHandlers.onTouchStart(oneFinger);
      jest.advanceTimersByTime(300);
      result.current.touchHandlers.onTouchStart(oneFinger);
      jest.advanceTimersByTime(300);
    });
    expect(onInteractionStart).not.toHaveBeenCalled();
    rerender(false);
    act(() => { jest.advanceTimersByTime(600); });
    expect(onInteractionStart).not.toHaveBeenCalled();
    rerender(true);
    act(() => result.current.touchHandlers.onTouchStart(oneFinger));
    unmount();
    jest.advanceTimersByTime(600);
    expect(onInteractionStart).not.toHaveBeenCalled();
  });

  it('allows manual control of isActive state', () => {
    const { result } = renderHook(() => useLongPressInteraction());
    
    expect(result.current.isActive).toBe(false);
    
    act(() => {
      result.current.setIsActive(true);
    });
    
    expect(result.current.isActive).toBe(true);
  });
});