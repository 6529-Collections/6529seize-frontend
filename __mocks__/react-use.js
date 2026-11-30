// __mocks__/react-use.js
const React = require('react');
module.exports = {
  useCss: jest.fn(() => ['mocked-classname-from-react-use-mock', jest.fn()]),
  useKey: jest.fn(),
  useClickAway: jest.fn(),
  useKeyPressEvent: jest.fn(),
  createBreakpoint: jest.fn(() => () => 'LG'),
  useIntersection: jest.fn(() => ({ isIntersecting: true })),
  useDebounce: jest.fn((value) => value),
  // Suites that render a copy control without testing it (for example the
  // Memes submission details) need the hook; suites that test copying mock
  // react-use themselves.
  useCopyToClipboard: jest.fn(() => [{ noUserInteraction: true }, jest.fn()]),
};
