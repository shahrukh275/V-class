"""V-Class AI service: deterministic mathematics and intent escalation.

The service is optional. The classroom works without it (the TypeScript engine handles the
everyday cases); when it is running, larger mathematics and unclear speech go through SymPy.
"""

__all__ = ["math_engine", "intent", "science", "server"]
