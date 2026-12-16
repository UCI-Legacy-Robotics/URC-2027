from setuptools import find_packages, setup

package_name = 'pi_stats'

setup(
    name=package_name,
    version='0.1.0',
    packages=find_packages(exclude=['test']),
    data_files=[
        ('share/ament_index/resource_index/packages', ['resource/' + package_name]),
        ('share/' + package_name, ['package.xml']),
    ],
    install_requires=['setuptools'],
    zip_safe=True,
    maintainer='Ethan Shih',
    maintainer_email='TODO@todo.com',
    description='Publishes Raspberry Pi 4 stats as rover_interfaces/PiStats.',
    license='BSD-3-Clause',
    extras_require={
        'test': ['pytest'],
    },
    entry_points={
        'console_scripts': [
            'pi_stats = pi_stats.pi_stats_node:main',
        ],
    },
)
